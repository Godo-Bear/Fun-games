import { useEffect, useMemo, useState } from 'react';
import type { ConnectionsPuzzle, Mode } from '../data/types';
import { GAMES, MODE_LABEL } from '../data';
import { GameShell } from '../components/GameShell';
import { useToast } from '../components/Toast';
import { usePersistentState } from '../lib/storage';
import { seededShuffle } from '../lib/daily';
import { RULES, boardDifficulty, type Difficulty } from '../lib/difficulty';
import { startDifficulty } from '../lib/dailyId';
import { recordResult } from '../lib/stats';

const LEVEL_BG = ['bg-[#f9df6d]', 'bg-[#a0c35a]', 'bg-[#b0c4ef]', 'bg-[#ba81c5]'];
const LEVEL_EMOJI = ['🟨', '🟩', '🟦', '🟪'];

interface Saved {
  order: string[];
  solved: number[]; // group indices, in the order they were solved/revealed
  mistakes: number;
  history: number[][]; // each guess as the group index of each word
  guessed: string[]; // sorted word keys of every guess, so repeats aren't penalised
  status: 'playing' | 'won' | 'lost';
  difficulty?: Difficulty;
}

/** Long single words can't wrap, so scale them to the tile width (a quarter of the board, about 600px max). */
function tileFit(word: string): React.CSSProperties | undefined {
  const longest = Math.max(...word.split(/[\s-]/).map((p) => p.length));
  if (longest < 7) return undefined;
  return { fontSize: `min(${longest <= 8 ? 18 : longest <= 10 ? 16 : longest <= 12 ? 14 : 12}px, calc((min(100vw, 640px) - 64px) / ${(longest * 2.9).toFixed(1)}))` };
}

function tileText(word: string) {
  if (word.length <= 7) return 'text-sm sm:text-lg';
  if (word.length <= 10) return 'text-[13px] sm:text-base';
  if (word.length <= 14) return 'text-[11px] sm:text-sm';
  return 'text-[10px] sm:text-xs';
}

export function Connections({ puzzle, mode, index, isDaily }: { puzzle: ConnectionsPuzzle; mode: Mode; index: number; isDaily: boolean }) {
  const groupOf = useMemo(() => {
    const m = new Map<string, number>();
    puzzle.groups.forEach((g, i) => g.words.forEach((w) => m.set(w, i)));
    return m;
  }, [puzzle]);

  const [saved, setSaved] = usePersistentState<Saved>(`board:${puzzle.id}`, () => ({
    order: seededShuffle(
      puzzle.groups.flatMap((g) => g.words),
      puzzle.id,
    ),
    solved: [],
    mistakes: 0,
    history: [],
    guessed: [],
    difficulty: startDifficulty(puzzle.id),
    status: 'playing',
  }));
  const [selected, setSelected] = useState<string[]>([]);
  const [shake, setShake] = useState(false);
  const [lifting, setLifting] = useState(false);
  const difficulty = boardDifficulty(saved);
  const MAX_MISTAKES: number = RULES[difficulty].mistakes;
  const [statsOpen, setStatsOpen] = useState(saved.status !== 'playing');
  const toast = useToast();

  const playing = saved.status === 'playing';

  // If the page was reloaded mid-reveal after a loss, finish revealing the groups.
  useEffect(() => {
    if (saved.status === 'lost' && saved.solved.length < 4) {
      const timer = window.setTimeout(() => {
        setSaved((s) => {
          const rest = [0, 1, 2, 3].filter((g) => !s.solved.includes(g));
          return s.solved.length < 4 ? { ...s, solved: [...s.solved, ...rest], order: [] } : s;
        });
      }, 3500);
      return () => window.clearTimeout(timer);
    }
  }, [saved.status, saved.solved.length, setSaved]);

  const toggle = (w: string) => {
    if (!playing || lifting) return;
    setSelected((s) => (s.includes(w) ? s.filter((x) => x !== w) : s.length < 4 ? [...s, w] : s));
  };

  const shuffle = () => setSaved((s) => ({ ...s, order: seededShuffle(s.order, Math.random().toString()) }));

  const end = (won: boolean, mistakes: number) => {
    recordResult(mode, 'connections', puzzle.id, { won, score: mistakes, difficulty }, isDaily);
    window.setTimeout(() => setStatsOpen(true), 1600);
  };

  const submit = () => {
    if (selected.length !== 4 || !playing || lifting) return;
    const groups = selected.map((w) => groupOf.get(w)!);
    const key = [...selected].sort().join('|');
    if ((saved.guessed ?? []).includes(key)) {
      toast('Already guessed!');
      return;
    }
    setLifting(true);
    window.setTimeout(() => {
      setLifting(false);
      const history = [...saved.history, groups];
      const guessed = [...(saved.guessed ?? []), key];
      if (groups.every((g) => g === groups[0])) {
        const solved = [...saved.solved, groups[0]];
        const won = solved.length === 4;
        setSaved({ ...saved, history, guessed, solved, order: saved.order.filter((w) => !selected.includes(w)), status: won ? 'won' : 'playing' });
        setSelected([]);
        if (won) {
          toast(['Perfect!', 'Great!', 'Solid!', 'Phew!'][saved.mistakes] ?? 'Done!');
          end(true, saved.mistakes);
        }
      } else {
        const counts = groups.reduce<Record<number, number>>((a, g) => ((a[g] = (a[g] ?? 0) + 1), a), {});
        const oneAway = Object.values(counts).some((c) => c === 3);
        const mistakes = saved.mistakes + 1;
        setShake(true);
        window.setTimeout(() => setShake(false), 550);
        if (mistakes >= MAX_MISTAKES) {
          toast('Next time!');
          const rest = [0, 1, 2, 3].filter((g) => !saved.solved.includes(g));
          setSaved({ ...saved, history, guessed, mistakes, status: 'lost' });
          setSelected([]);
          // reveal remaining groups one by one
          rest.forEach((g, i) =>
            window.setTimeout(() => {
              setSaved((s) => ({ ...s, solved: [...s.solved, g], order: s.order.filter((w) => groupOf.get(w) !== g) }));
            }, 700 * (i + 1)),
          );
          end(false, mistakes);
        } else {
          if (oneAway) toast('One away…');
          setSaved({ ...saved, history, guessed, mistakes });
        }
      }
    }, 650);
  };

  const name = GAMES.connections.name[mode];
  const share = playing
    ? null
    : `${name} ${index < 0 ? 'Unlimited' : `No. ${index + 1}`}\n${MODE_LABEL[mode].emoji} ${MODE_LABEL[mode].long}\n` +
      saved.history.map((h) => h.map((g) => LEVEL_EMOJI[puzzle.groups[g].level]).join('')).join('\n');

  return (
    <GameShell
      game="connections"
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
              setSelected([]);
              setSaved({ ...saved, status: 'lost', solved: [...saved.solved, ...[0, 1, 2, 3].filter((g) => !saved.solved.includes(g))], order: [] });
              end(false, saved.mistakes);
            }
          : undefined
      }
      resultTitle={saved.status === 'won' ? ['Perfect!', 'Great!', 'Solid!', 'Phew!'][saved.mistakes] : 'Next time!'}
      resultText={
        <div className="flex flex-col items-center gap-1">
          {saved.history.map((h, i) => (
            <div key={i} className="flex gap-1">
              {h.map((g, j) => (
                <span key={j} className={`h-6 w-6 rounded ${LEVEL_BG[puzzle.groups[g].level]}`} />
              ))}
            </div>
          ))}
        </div>
      }
      howTo={
        <>
          <p>
            Find groups of <strong>four items</strong> that share something in common.
          </p>
          <ul className="list-disc space-y-1 pl-5">
            <li>Select four items and tap <strong>Submit</strong> to check if your guess is correct.</li>
            <li>Find all four groups without making {MAX_MISTAKES} mistakes!</li>
          </ul>
          <p className="font-bold">Category examples</p>
          <ul className="list-disc space-y-1 pl-5">
            {mode === 'medtech' ? (
              <>
                <li>Cardiac devices: PACEMAKER, STENT, VALVE, DEFIBRILLATOR</li>
                <li>___ ART: PRIOR, STATE OF THE, POP, CLIP</li>
              </>
            ) : (
              <>
                <li>Aussie animals: KOALA, WOMBAT, EMU, ECHIDNA</li>
                <li>___FISH: SWORD, STAR, JELLY, CAT</li>
              </>
            )}
          </ul>
          <p>Categories will always be more specific than “5-LETTER WORDS” or “NAMES”. Each puzzle has exactly one solution — watch out for words that seem to belong to multiple categories!</p>
          <p className="font-bold">Difficulty</p>
          <div className="flex flex-wrap gap-2 text-sm font-semibold text-ink">
            {['Straightforward', 'Medium', 'Tricky', 'Wordplay'].map((t, i) => (
              <span key={t} className={`rounded px-2 py-1 ${LEVEL_BG[i]}`}>
                {t}
              </span>
            ))}
          </div>
        </>
      }
    >
      <div className="mx-auto flex w-full max-w-[600px] flex-1 flex-col items-center pt-4">
        <p className="mb-4 text-center text-[15px]">Create four groups of four!</p>
        <div className="flex w-full flex-col gap-2">
          {saved.solved.map((g) => {
            const grp = puzzle.groups[g];
            return (
              <div key={g} className={`animate-pop flex h-20 flex-col items-center justify-center rounded-md px-2 text-center text-ink sm:h-24 ${LEVEL_BG[grp.level]}`}>
                <div className="text-sm font-extrabold tracking-wide uppercase sm:text-base">{grp.category}</div>
                <div className="text-xs uppercase sm:text-sm">{grp.words.join(', ')}</div>
              </div>
            );
          })}
          <div className="grid grid-cols-4 gap-2">
            {saved.order.map((w) => {
              const sel = selected.includes(w);
              const liftIdx = lifting ? selected.indexOf(w) : -1;
              return (
                <button
                  key={w}
                  onClick={() => toggle(w)}
                  disabled={!playing}
                  style={{ ...tileFit(w), ...(liftIdx >= 0 ? { animationDelay: `${liftIdx * 90}ms` } : {}) }}
                  className={`flex h-20 items-center justify-center rounded-md px-1 text-center leading-tight font-bold break-words uppercase transition-colors duration-150 select-none sm:h-24 ${tileText(
                    w,
                  )} ${sel ? 'bg-[#5a594e] text-white dark:bg-[#a8a79c] dark:text-ink' : 'bg-[#efefe6] text-ink dark:bg-[#3a3a3c] dark:text-white'} ${
                    liftIdx >= 0 ? 'animate-lift' : ''
                  } ${shake && sel ? 'animate-shake' : ''} active:scale-95`}
                >
                  {w}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-5 flex items-center gap-2 text-sm">
          Mistakes remaining:
          <div className="flex gap-1.5">
            {Array.from({ length: MAX_MISTAKES }, (_, i) => (
              <span
                key={i}
                className={`h-3.5 w-3.5 rounded-full transition-all duration-300 ${i < MAX_MISTAKES - saved.mistakes ? 'bg-[#5a594e] dark:bg-neutral-300' : 'scale-0 bg-transparent'}`}
              />
            ))}
          </div>
        </div>

        {playing ? (
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <button onClick={shuffle} className="rounded-full border border-ink px-5 py-3 font-semibold dark:border-neutral-300">
              Shuffle
            </button>
            <button
              onClick={() => setSelected([])}
              disabled={!selected.length}
              className="rounded-full border border-ink px-5 py-3 font-semibold disabled:border-neutral-300 disabled:text-neutral-400 dark:border-neutral-300 dark:disabled:border-neutral-700 dark:disabled:text-neutral-600"
            >
              Deselect all
            </button>
            <button
              onClick={submit}
              disabled={selected.length !== 4}
              className="rounded-full border border-ink bg-ink px-6 py-3 font-semibold text-white disabled:border-neutral-300 disabled:bg-transparent disabled:text-neutral-400 dark:border-white dark:bg-white dark:text-ink dark:disabled:border-neutral-700 dark:disabled:bg-transparent dark:disabled:text-neutral-600"
            >
              Submit
            </button>
          </div>
        ) : (
          <button onClick={() => setStatsOpen(true)} className="mt-5 rounded-full border border-ink px-6 py-3 font-semibold dark:border-neutral-300">
            View results
          </button>
        )}
      </div>
    </GameShell>
  );
}
