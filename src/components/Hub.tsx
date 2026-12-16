import { useEffect, useState } from 'react';
import { Check, Infinity as InfinityIcon, Library, Moon, Sun } from 'lucide-react';
import { GameIcon } from './GameIcon';
import { SocialBanner, SocialNav } from './SocialBanner';
import { UNLIMITED_GAMES, newUnlimitedId } from '../lib/unlimited';
import type { GameId } from '../data/types';
import { GAMES, GAME_ORDER, MODE_LABEL, dailyPuzzleId, puzzleList } from '../data';
import { useApp } from '../lib/app';
import { displayStreak, getStats } from '../lib/stats';
import { formatDate } from '../lib/daily';
import { readJSON } from '../lib/storage';

const BLURB: Record<GameId, string> = {
  wordle: 'STENT? CLAIM? PRIOR? Crack the term in six goes.',
  connections: 'Sort patent jargon, devices and wordplay into four groups.',
  strands: 'Stitch the letter board together to reveal a surgical or IP theme.',
  mini: 'A five-by-five crossword with IP Australia flavour.',
  inventors: 'Match medical breakthroughs and famous patents to the people behind them.',
  clues: 'Five clues, each easier than the last — name the medtech invention.',
};

export function Hub() {
  const { mode, dark, toggleDark, play } = useApp();
  const [, force] = useState(0);
  useEffect(() => {
    const r = () => force((n) => n + 1);
    window.addEventListener('dailyfiling:stats', r);
    return () => window.removeEventListener('dailyfiling:stats', r);
  }, []);

  return (
    <div className="min-h-dvh">
      <header className="border-b border-ink dark:border-neutral-600">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-2 text-xs">
          <span className="hidden font-semibold tracking-wide text-neutral-600 sm:inline dark:text-neutral-400">{formatDate()}</span>
          <div className="ml-auto flex items-center gap-1">
            <SocialNav />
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
            Daily puzzles for the IP Australia &amp; medtech crowd
          </p>
        </div>

        <SocialBanner />

        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {GAME_ORDER.map((game) => {
            const meta = GAMES[game];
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
                  <GameIcon game={game} size={76} className="text-ink transition-transform duration-300 group-hover:scale-110" />
                </div>
                <div className="flex flex-1 flex-col p-5">
                  <h2 className="font-serif text-2xl font-black">{meta.name[mode]}</h2>
                  <p className="mt-1 flex-1 text-sm text-neutral-600 dark:text-neutral-400">{BLURB[game]}</p>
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
                      title="Practise an archive puzzle"
                    >
                      <Library size={16} /> Practice
                    </button>
                  </div>
                  {UNLIMITED_GAMES.includes(game) && (
                    <button
                      onClick={() => play(newUnlimitedId(mode, game))}
                      className="mt-2 flex items-center justify-center gap-1.5 rounded-full py-1.5 text-sm font-bold hover:bg-neutral-100 dark:hover:bg-neutral-800"
                    >
                      <InfinityIcon size={16} /> Unlimited play
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>

        <footer className="mt-12 border-t border-rule pt-6 text-center text-xs text-neutral-500 dark:border-rule-dark">
          Stats, streaks and progress are saved on this device and synced to your account, so you can play with friends on any device. An independent fan project inspired by daily newspaper puzzles.
        </footer>
      </div>
    </div>
  );
}
