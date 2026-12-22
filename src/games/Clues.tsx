import { useMemo, useRef, useState } from 'react';
import { Lock, SkipForward } from 'lucide-react';
import type { CluePuzzle, Mode } from '../data/types';
import { GAMES, MODE_LABEL } from '../data';
import { clueOptions } from '../lib/unlimited';
import { GameShell } from '../components/GameShell';
import { useToast } from '../components/Toast';
import { usePersistentState } from '../lib/storage';
import { RULES, boardDifficulty, type Difficulty } from '../lib/difficulty';
import { startDifficulty } from '../lib/dailyId';
import { recordResult } from '../lib/stats';

const SKIP = '__skip__';
const norm = (s: string) => s.toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

interface Saved {
  guesses: string[];
  status: 'playing' | 'won' | 'lost';
  difficulty?: Difficulty;
}

export function Clues({ puzzle, mode, index, isDaily }: { puzzle: CluePuzzle; mode: Mode; index: number; isDaily: boolean }) {
  const options = useMemo(() => clueOptions(mode), [mode]);
  const [saved, setSaved] = usePersistentState<Saved>(`board:${puzzle.id}`, () => ({ guesses: [], status: 'playing', difficulty: startDifficulty(puzzle.id) }));
  const difficulty = boardDifficulty(saved);
  // easier levels get extra guesses once all five clues are showing
  const maxGuesses = 5 + RULES[difficulty].extraClueGuesses;
  const [text, setText] = useState('');
  const [focused, setFocused] = useState(false);
  const [shake, setShake] = useState(false);
  const [statsOpen, setStatsOpen] = useState(saved.status !== 'playing');
  const inputRef = useRef<HTMLInputElement>(null);
  const toast = useToast();
  const playing = saved.status === 'playing';
  const shown = playing ? Math.min(5, saved.guesses.length + 1) : 5;
  const used = new Set(saved.guesses);
  const matches = text ? options.filter((o) => norm(o).includes(norm(text)) && !used.has(o)).slice(0, 6) : [];

  const submit = (guess: string) => {
    if (!playing) return;
    const exact = guess === SKIP ? SKIP : options.find((o) => norm(o) === norm(guess)) ?? matches[0];
    if (!exact) {
      toast('Pick an answer from the list');
      return;
    }
    if (exact !== SKIP && used.has(exact)) {
      toast('Already guessed');
      return;
    }
    setText('');
    const guesses = [...saved.guesses, exact];
    if (exact === puzzle.answer) {
      setSaved({ guesses, status: 'won', difficulty });
      toast(['Genius!', 'Brilliant!', 'Impressive!', 'Nice work!', 'Phew!'][guesses.length - 1], 2000);
      recordResult(mode, 'clues', puzzle.id, { won: true, score: guesses.length, difficulty }, isDaily);
      window.setTimeout(() => setStatsOpen(true), 1500);
      return;
    }
    if (exact !== SKIP) {
      setShake(true);
      window.setTimeout(() => setShake(false), 500);
    }
    if (guesses.length >= maxGuesses) {
      setSaved({ guesses, status: 'lost', difficulty });
      toast(puzzle.answer, 2500);
      recordResult(mode, 'clues', puzzle.id, { won: false, score: maxGuesses + 1, difficulty }, isDaily);
      window.setTimeout(() => setStatsOpen(true), 1800);
    } else {
      setSaved({ guesses, status: 'playing', difficulty });
      if (exact !== SKIP) toast(guesses.length >= 5 ? `Not quite — ${maxGuesses - guesses.length} more ${maxGuesses - guesses.length === 1 ? 'try' : 'tries'}` : 'Not quite — here’s another clue');
    }
    inputRef.current?.focus();
  };

  const name = GAMES.clues.name[mode];
  const share = playing
    ? null
    : `${name} ${index < 0 ? 'Unlimited' : `No. ${index + 1}`} ${saved.status === 'won' ? saved.guesses.length : 'X'}/${maxGuesses}\n${MODE_LABEL[mode].emoji} ${MODE_LABEL[mode].long}\n` +
      Array.from({ length: maxGuesses }, (_, i) => {
        const g = saved.guesses[i];
        if (g === undefined) return '⬜';
        if (g === puzzle.answer) return '🟩';
        return g === SKIP ? '⬛' : '🟥';
      }).join('');

  return (
    <GameShell
      game="clues"
      mode={mode}
      puzzleId={puzzle.id}
      index={index}
      isDaily={isDaily}
      share={share}
      statsOpen={statsOpen}
      setStatsOpen={setStatsOpen}
      onGiveUp={
        playing
          ? () => {
              setText('');
              setSaved({ guesses: saved.guesses, status: 'lost', difficulty });
              recordResult(mode, 'clues', puzzle.id, { won: false, score: maxGuesses + 1, difficulty }, isDaily);
              window.setTimeout(() => setStatsOpen(true), 1200);
            }
          : undefined
      }
      resultTitle={saved.status === 'won' ? `Solved on clue ${saved.guesses.length}!` : 'Stumped!'}
      resultText={
        <>
          <p>
            The answer was <strong>{puzzle.answer}</strong>.
          </p>
          <p className="mt-2 rounded-md bg-neutral-100 p-3 text-sm dark:bg-neutral-800">💡 {puzzle.fact}</p>
        </>
      }
      howTo={
        <>
          <p>
            Name the {mode === 'medtech' ? 'medical invention' : 'invention'} from <strong>five clues</strong>. The first clue is the hardest; each one gets easier.
          </p>
          <ul className="list-disc space-y-1 pl-5">
            <li>Start typing and pick your answer from the list — spelling won’t trip you up.</li>
            <li>A wrong guess (or a skip) unlocks the next clue.</li>
            {maxGuesses > 5 && <li>On this level you get {maxGuesses - 5} extra {maxGuesses - 5 === 1 ? 'try' : 'tries'} once the last clue is showing.</li>}
            <li>Solve it on the earliest clue you can. You have five chances.</li>
          </ul>
        </>
      }
    >
      <div className="mx-auto w-full max-w-xl pt-4">
        <ol className="space-y-2">
          {puzzle.clues.map((clue, i) => {
            const visible = i < shown;
            // the last clue lists every guess made on it (easier levels allow extra tries there)
            const gs = i === 4 ? saved.guesses.slice(4) : saved.guesses[i] !== undefined ? [saved.guesses[i]] : [];
            return (
              <li
                key={i}
                className={`flex gap-3 rounded-lg border p-3 transition-all ${
                  visible ? 'animate-fade-in border-rule bg-white dark:border-rule-dark dark:bg-night-2' : 'border-dashed border-rule text-neutral-400 dark:border-rule-dark'
                }`}
              >
                <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-bold ${visible ? 'bg-[#f2a7b8] text-ink' : 'bg-neutral-200 dark:bg-neutral-800'}`}>{i + 1}</span>
                <div className="flex-1">
                  {visible ? <p className="text-[15px] leading-snug">{clue}</p> : <p className="flex items-center gap-1.5 text-sm"><Lock size={14} /> Clue {i + 1} — {['hardest', 'tough', 'medium', 'easier', 'easiest'][i]}</p>}
                  {gs.map((g, k) => (
                    <p key={k} className={`mt-1 text-xs font-semibold ${g === puzzle.answer ? 'text-hit' : g === SKIP ? 'text-neutral-500' : 'text-red-600 line-through'}`}>
                      {g === SKIP ? 'Skipped' : g}
                    </p>
                  ))}
                  {i === 4 && visible && playing && maxGuesses > 5 && (
                    <p className="mt-1 text-xs text-neutral-500">
                      {maxGuesses - Math.max(4, saved.guesses.length)} {maxGuesses - Math.max(4, saved.guesses.length) === 1 ? 'try' : 'tries'} left on this clue
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ol>

        {playing ? (
          <div className="relative mt-5">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (text) submit(text);
              }}
              className={`flex gap-2 ${shake ? 'animate-shake' : ''}`}
            >
              <input
                ref={inputRef}
                value={text}
                onChange={(e) => {
                  setText(e.target.value);
                  setFocused(true);
                }}
                onFocus={() => setFocused(true)}
                // delay so a tap on a suggestion lands first; only hide if focus really moved away
                onBlur={() => window.setTimeout(() => setFocused(document.activeElement === inputRef.current), 150)}
                placeholder="Type an invention…"
                className="min-w-0 flex-1 rounded-full border border-ink bg-white px-4 py-3 text-base sm:px-5 outline-none focus:ring-2 focus:ring-[#f2a7b8] dark:border-neutral-400 dark:bg-night-2"
                aria-label="Your guess"
                autoComplete="off"
              />
              <button type="submit" disabled={!text} className="shrink-0 rounded-full bg-ink px-4 py-3 font-bold text-white disabled:opacity-40 sm:px-5 dark:bg-white dark:text-ink">
                Guess
              </button>
              <button type="button" onClick={() => submit(SKIP)} className="flex shrink-0 items-center gap-1 rounded-full border border-ink px-3 py-3 font-semibold sm:px-4 dark:border-neutral-400" title="Skip to the next clue">
                <SkipForward size={16} />
                <span className="hidden sm:inline">Skip</span>
              </button>
            </form>
            {focused && matches.length > 0 && (
              <ul className="absolute right-0 left-0 z-20 mt-1 overflow-hidden rounded-xl border border-rule bg-white shadow-lg dark:border-rule-dark dark:bg-night-2" role="listbox">
                {matches.map((m) => (
                  <li key={m}>
                    <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => submit(m)} className="block w-full px-5 py-2.5 text-left hover:bg-neutral-100 dark:hover:bg-neutral-800" role="option">
                      {m}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : (
          <div className="mt-5 text-center">
            <p className="mb-3 text-lg">
              Answer: <strong>{puzzle.answer}</strong>
            </p>
            <button onClick={() => setStatsOpen(true)} className="rounded-full border border-ink px-6 py-3 font-semibold dark:border-neutral-300">
              View results
            </button>
          </div>
        )}
      </div>
    </GameShell>
  );
}
