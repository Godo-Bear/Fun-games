import { useEffect, useState } from 'react';
import { Check, Grid2x2, Library, Lightbulb, Moon, Search, Spline, SquareStack, Sun, Users, Type } from 'lucide-react';
import type { GameId } from '../data/types';
import { GAMES, GAME_ORDER, MODE_LABEL, dailyPuzzleId, puzzleList } from '../data';
import { useApp } from '../lib/app';
import { displayStreak, getStats } from '../lib/stats';
import { formatDate } from '../lib/daily';
import { readJSON } from '../lib/storage';
import { ModeToggle } from './ModeToggle';

const ICONS: Record<GameId, typeof Type> = {
  wordle: Type,
  connections: SquareStack,
  strands: Spline,
  mini: Grid2x2,
  inventors: Lightbulb,
  clues: Search,
};

const BLURB: Record<GameId, { medtech: string; general: string }> = {
  wordle: { medtech: 'STENT? CLAIM? PRIOR? Crack the term in six.', general: 'The classic five-letter brain teaser.' },
  connections: { medtech: 'Sort patent jargon, devices and wordplay into four groups.', general: 'Find the hidden links between sixteen words.' },
  strands: { medtech: 'Untangle the board to reveal a surgical or IP theme.', general: 'Untangle the letter board to reveal the theme.' },
  mini: { medtech: 'A five-by-five filing with IP Australia flavour.', general: 'A quick five-by-five crossword.' },
  clues: { medtech: 'Five clues, each easier than the last — name the medtech invention.', general: 'Five clues, each easier than the last — name the invention.' },
  inventors: { medtech: 'Match medical breakthroughs and famous patents to the people behind them.', general: 'Match famous inventions to their creators.' },
};

export function Hub({ onOpenGroups }: { onOpenGroups: () => void }) {
  const { mode, setMode, dark, toggleDark, play } = useApp();
  const [, force] = useState(0);
  useEffect(() => {
    const r = () => force((n) => n + 1);
    window.addEventListener('dailyfiling:stats', r);
    return () => window.removeEventListener('dailyfiling:stats', r);
  }, []);
  const activeGroup = readJSON<{ code: string; name: string } | null>('activeGroup', null);

  return (
    <div className="min-h-dvh">
      <header className="border-b border-ink dark:border-neutral-600">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-2 text-xs">
          <span className="font-semibold tracking-wide text-neutral-600 dark:text-neutral-400">{formatDate()}</span>
          <div className="flex items-center gap-1">
            <button
              onClick={onOpenGroups}
              className="flex items-center gap-1.5 rounded-full border border-ink px-3 py-1 font-semibold hover:bg-ink hover:text-white dark:border-neutral-400 dark:hover:bg-white dark:hover:text-ink"
            >
              <Users size={14} /> {activeGroup ? activeGroup.name : 'Groups'}
            </button>
            <button onClick={toggleDark} className="rounded-full p-2 hover:bg-neutral-200 dark:hover:bg-neutral-800" aria-label="Toggle dark mode">
              {dark ? <Sun size={18} /> : <Moon size={18} />}
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-5xl px-4 pb-16">
        <div className="border-b-4 border-double border-ink py-8 text-center dark:border-neutral-500">
          <h1 className="font-serif text-5xl font-black tracking-tight sm:text-7xl">{MODE_LABEL[mode].masthead}</h1>
          <p className="mt-3 text-sm tracking-[0.2em] text-neutral-600 uppercase dark:text-neutral-400">
            {mode === 'medtech' ? 'Puzzles for the IP Australia & medtech crowd' : 'Six daily puzzles for curious minds'}
          </p>
          <div className="mt-6 flex justify-center">
            <ModeToggle mode={mode} onChange={setMode} />
          </div>
        </div>

        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {GAME_ORDER.map((game) => {
            const meta = GAMES[game];
            const Icon = ICONS[game];
            const list = puzzleList(mode, game) as { id: string }[];
            const daily = dailyPuzzleId(mode, game);
            const stats = getStats(mode, game);
            const todayResult = stats.results[daily];
            const inProgress = !todayResult && readJSON<unknown>(`board:${daily}`, null) !== null;
            const solvedCount = list.filter((p) => stats.results[p.id]).length;
            return (
              <article
                key={game}
                className="group flex flex-col overflow-hidden rounded-xl border border-rule bg-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg dark:border-rule-dark dark:bg-night-2"
              >
                <div className="flex h-36 items-center justify-center" style={{ background: dark ? meta.darkColor : meta.color }}>
                  <Icon size={64} strokeWidth={1.6} className="text-ink transition-transform duration-300 group-hover:scale-110" />
                </div>
                <div className="flex flex-1 flex-col p-5">
                  <h2 className="font-serif text-2xl font-black">{meta.name[mode]}</h2>
                  <p className="mt-1 flex-1 text-sm text-neutral-600 dark:text-neutral-400">{BLURB[game][mode]}</p>
                  <div className="mt-3 flex items-center gap-3 text-xs text-neutral-500">
                    <span>
                      🔥 {displayStreak(stats)} day streak
                    </span>
                    <span>
                      {solvedCount}/{list.length} played
                    </span>
                  </div>
                  <div className="mt-4 flex gap-2">
                    <button
                      onClick={() => play(daily)}
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-ink py-2.5 text-sm font-bold text-white hover:opacity-90 dark:bg-white dark:text-ink"
                    >
                      {todayResult ? (
                        <>
                          <Check size={16} /> See today’s result
                        </>
                      ) : inProgress ? (
                        'Continue'
                      ) : (
                        'Play today'
                      )}
                    </button>
                    <button
                      onClick={() => play(list.find((p) => !stats.results[p.id] && p.id !== daily)?.id ?? list[0].id)}
                      className="flex items-center gap-1.5 rounded-full border border-ink px-4 py-2.5 text-sm font-bold hover:bg-neutral-100 dark:border-neutral-400 dark:hover:bg-neutral-800"
                      title="Practice an archive puzzle"
                    >
                      <Library size={16} /> Practice
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
          <article
            onClick={onOpenGroups}
            className="flex cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed border-rule p-6 text-center transition-colors hover:border-ink dark:border-rule-dark dark:hover:border-neutral-300"
          >
            <Users size={48} strokeWidth={1.5} />
            <h2 className="font-serif text-2xl font-black">Play with a group</h2>
            <p className="text-sm text-neutral-600 dark:text-neutral-400">Start a group, share the code, and compete on a shared leaderboard — no time limit.</p>
          </article>
        </div>

        <footer className="mt-12 border-t border-rule pt-6 text-center text-xs text-neutral-500 dark:border-rule-dark">
          Stats, streaks and progress are saved on this device, separately for each mode. An independent fan project inspired by daily newspaper puzzles.
        </footer>
      </div>
    </div>
  );
}
