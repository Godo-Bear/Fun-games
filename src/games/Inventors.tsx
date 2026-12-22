import { useMemo, useState } from 'react';
import { MapPin } from 'lucide-react';
import type { InventorsPuzzle, Mode } from '../data/types';
import { GAMES, MODE_LABEL } from '../data';
import { GameShell } from '../components/GameShell';
import { useToast } from '../components/Toast';
import { usePersistentState } from '../lib/storage';
import { seededShuffle } from '../lib/daily';
import { RULES, boardDifficulty, type Difficulty } from '../lib/difficulty';
import { startDifficulty } from '../lib/dailyId';
import { recordResult } from '../lib/stats';

const PAIR_COLORS = ['bg-[#f9df6d]', 'bg-[#a0c35a]', 'bg-[#b0c4ef]', 'bg-[#ba81c5]', 'bg-[#f6b47b]'];

interface Saved {
  matched: number[];
  mistakes: number;
  log: boolean[];
  status: 'playing' | 'won' | 'lost';
  difficulty?: Difficulty;
}

export function Inventors({ puzzle, mode, index, isDaily }: { puzzle: InventorsPuzzle; mode: Mode; index: number; isDaily: boolean }) {
  const order = useMemo(() => seededShuffle(puzzle.pairs.map((_, i) => i), puzzle.id + ':inventors'), [puzzle]);
  const [saved, setSaved] = usePersistentState<Saved>(`board:${puzzle.id}`, () => ({ matched: [], mistakes: 0, log: [], status: 'playing', difficulty: startDifficulty(puzzle.id) }));
  const difficulty = boardDifficulty(saved);
  const MAX_MISTAKES: number = RULES[difficulty].mistakes;
  const [pickInvention, setPickInvention] = useState<number | null>(null);
  const [pickInventor, setPickInventor] = useState<number | null>(null);
  const [wrong, setWrong] = useState<[number, number] | null>(null);
  const [statsOpen, setStatsOpen] = useState(saved.status !== 'playing');
  const toast = useToast();
  const playing = saved.status === 'playing';
  const revealAll = saved.status === 'lost';

  const attempt = (inv: number, who: number) => {
    setPickInvention(null);
    setPickInventor(null);
    if (inv === who) {
      const matched = [...saved.matched, inv];
      const won = matched.length === puzzle.pairs.length;
      setSaved({ ...saved, matched, log: [...saved.log, true], status: won ? 'won' : 'playing' });
      if (won) {
        toast(saved.mistakes === 0 ? 'Flawless!' : 'All matched!');
        recordResult(mode, 'inventors', puzzle.id, { won: true, score: saved.mistakes, difficulty }, isDaily);
        window.setTimeout(() => setStatsOpen(true), 1500);
      }
    } else {
      const mistakes = saved.mistakes + 1;
      setWrong([inv, who]);
      window.setTimeout(() => setWrong(null), 550);
      if (mistakes >= MAX_MISTAKES) {
        setSaved({ ...saved, mistakes, log: [...saved.log, false], status: 'lost' });
        toast('Out of guesses — here are the answers');
        recordResult(mode, 'inventors', puzzle.id, { won: false, score: mistakes, difficulty }, isDaily);
        window.setTimeout(() => setStatsOpen(true), 2200);
      } else {
        setSaved({ ...saved, mistakes, log: [...saved.log, false] });
        toast('Not a match');
      }
    }
  };

  const chooseInvention = (i: number) => {
    if (!playing || saved.matched.includes(i)) return;
    if (pickInventor !== null) attempt(i, pickInventor);
    else setPickInvention(pickInvention === i ? null : i);
  };
  const chooseInventor = (i: number) => {
    if (!playing || saved.matched.includes(i)) return;
    if (pickInvention !== null) attempt(pickInvention, i);
    else setPickInventor(pickInventor === i ? null : i);
  };

  const colorOf = (i: number) => {
    const k = saved.matched.indexOf(i);
    return k >= 0 ? PAIR_COLORS[k % PAIR_COLORS.length] : revealAll ? 'bg-neutral-300 dark:bg-neutral-600' : '';
  };

  const name = GAMES.inventors.name[mode];
  const share = playing
    ? null
    : `${name} ${index < 0 ? 'Unlimited' : `No. ${index + 1}`}\n${MODE_LABEL[mode].emoji} ${MODE_LABEL[mode].long}\n${saved.log.map((ok) => (ok ? '✅' : '❌')).join('')}\n${saved.matched.length}/${puzzle.pairs.length} matched · ${saved.mistakes} mistake${saved.mistakes === 1 ? '' : 's'}`;

  const base = 'w-full rounded-lg border px-3 py-2.5 text-left transition-all duration-150 select-none';

  return (
    <GameShell
      game="inventors"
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
              setPickInvention(null);
              setPickInventor(null);
              setSaved({ ...saved, status: 'lost' });
              recordResult(mode, 'inventors', puzzle.id, { won: false, score: saved.mistakes, difficulty }, isDaily);
              window.setTimeout(() => setStatsOpen(true), 1500);
            }
          : undefined
      }
      resultTitle={saved.status === 'won' ? (saved.mistakes === 0 ? 'Flawless!' : 'All matched!') : 'Next time!'}
      resultText={
        <ul className="space-y-1 text-sm">
          {puzzle.pairs.map((p) => (
            <li key={p.invention}>
              <strong>{p.invention}</strong> — {p.inventor} <span className="text-neutral-500">({p.place})</span>
            </li>
          ))}
        </ul>
      }
      howTo={
        <>
          <p>
            Match each <strong>invention</strong> to the <strong>person (or people)</strong> who created it.
          </p>
          <ul className="list-disc space-y-1 pl-5">
            <li>Tap an invention, then tap its creator (or the other way round).</li>
            <li>Correct pairs lock in with a matching colour and reveal where it happened.</li>
            <li>You can make {MAX_MISTAKES - 1} mistakes — the {MAX_MISTAKES}th ends the game.</li>
          </ul>
        </>
      }
    >
      <div className="mx-auto w-full max-w-3xl pt-4">
        <h2 className="mb-1 text-center font-serif text-2xl font-black">{puzzle.title}</h2>
        <div className="mb-4 flex items-center justify-center gap-2 text-sm">
          Mistakes remaining:
          <div className="flex gap-1.5">
            {Array.from({ length: MAX_MISTAKES }, (_, i) => (
              <span key={i} className={`h-3.5 w-3.5 rounded-full transition-all duration-300 ${i < MAX_MISTAKES - saved.mistakes ? 'bg-[#5a594e] dark:bg-neutral-300' : 'scale-0'}`} />
            ))}
          </div>
        </div>
        <div className="grid grid-cols-[1.3fr_1fr] gap-3 sm:gap-6">
          <div>
            <h3 className="mb-2 text-xs font-bold tracking-widest text-neutral-500 uppercase">Invention</h3>
            <div className="space-y-2">
              {puzzle.pairs.map((p, i) => {
                const done = saved.matched.includes(i) || revealAll;
                return (
                  <button
                    key={i}
                    onClick={() => chooseInvention(i)}
                    className={`${base} ${colorOf(i)} ${done ? 'border-transparent text-ink' : pickInvention === i ? 'border-ink bg-[#5a594e] text-white dark:bg-neutral-200 dark:text-ink' : 'border-rule bg-white hover:border-ink dark:border-rule-dark dark:bg-night-2 dark:hover:border-neutral-300'} ${
                      wrong?.[0] === i ? 'animate-shake' : ''
                    }`}
                  >
                    <div className="text-sm font-bold sm:text-base">{p.invention}</div>
                    <div className={`text-xs ${done || pickInvention === i ? 'opacity-80' : 'text-neutral-500'}`}>{p.detail}</div>
                    {done && (
                      <div className="animate-fade-in mt-1 text-xs">
                        <span className="inline-flex items-center gap-0.5 font-semibold">
                          <MapPin size={12} /> {p.place}
                        </span>{' '}
                        — {p.fact}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
          <div>
            <h3 className="mb-2 text-xs font-bold tracking-widest text-neutral-500 uppercase">Creator</h3>
            <div className="space-y-2">
              {order.map((i) => {
                const done = saved.matched.includes(i) || revealAll;
                return (
                  <button
                    key={i}
                    onClick={() => chooseInventor(i)}
                    className={`${base} min-h-14 text-sm font-semibold sm:text-base ${colorOf(i)} ${
                      done ? 'border-transparent text-ink' : pickInventor === i ? 'border-ink bg-[#5a594e] text-white dark:bg-neutral-200 dark:text-ink' : 'border-rule bg-[#efefe6] hover:border-ink dark:border-rule-dark dark:bg-[#3a3a3c] dark:hover:border-neutral-300'
                    } ${wrong?.[1] === i ? 'animate-shake' : ''}`}
                  >
                    {puzzle.pairs[i].inventor}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
        {!playing && (
          <div className="mt-5 text-center">
            <button onClick={() => setStatsOpen(true)} className="rounded-full border border-ink px-6 py-3 font-semibold dark:border-neutral-300">
              View results
            </button>
          </div>
        )}
      </div>
    </GameShell>
  );
}
