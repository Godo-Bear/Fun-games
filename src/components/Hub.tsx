import { useEffect, useState } from 'react';
import { Check, Infinity as InfinityIcon, Moon, Sun } from 'lucide-react';
import { GameIcon } from './GameIcon';
import { FeedbackButton } from './Feedback';
import { Tips } from './Tips';
import { SocialBanner, SocialNav } from './SocialBanner';
import { newUnlimitedId } from '../lib/unlimited';
import type { GameId, Mode } from '../data/types';
import { ModeToggle } from './ModeToggle';
import { DifficultyPicker } from './DifficultyPicker';
import { StreakCard } from './StreakCard';
import { GAMES, GAME_ORDER, MODE_LABEL, puzzleList } from '../data';
import { todaysDailies } from '../lib/dailyId';
import { DIFFICULTIES, DIFFICULTY_LABEL } from '../lib/difficulty';
import { useApp } from '../lib/app';
import { displayStreak, getStats } from '../lib/stats';
import { formatDate } from '../lib/daily';
import { readJSON } from '../lib/storage';

const BLURB: Record<GameId, Record<Mode, string>> = {
  wordle: { medtech: 'STENT? CLAIM? PRIOR? Crack the term in a handful of goes.', general: 'The classic five-letter brain teaser.' },
  connections: { medtech: 'Sort patent jargon, devices and wordplay into four groups.', general: 'Find the hidden links between sixteen words.' },
  strands: { medtech: 'Stitch the letter board together to reveal a surgical or IP theme.', general: 'Untangle the letter board to reveal the theme.' },
  mini: { medtech: 'A five-by-five crossword with IP Australia flavour.', general: 'A quick five-by-five crossword.' },
  inventors: { medtech: 'Match medical breakthroughs and famous patents to the people behind them.', general: 'Match famous inventions to their creators.' },
  clues: { medtech: 'Five clues, each easier than the last — name the medtech invention.', general: 'Five clues, each easier than the last — name the invention.' },
  claims: { medtech: 'Put a medtech patent claim back together: “a” before “the”.', general: 'Put the parts of a toaster, a tent or a thong back in order.' },
};

export function Hub() {
  const { mode, setMode, dark, toggleDark, play } = useApp();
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
            {mode === 'medtech' ? 'Daily puzzles for the IP Australia & medtech crowd' : 'Daily puzzles for curious minds'}
          </p>
          <div className="mt-6 flex justify-center">
            <ModeToggle mode={mode} onChange={setMode} />
          </div>
          <div className="mt-4">
            <DifficultyPicker />
          </div>
          <StreakCard />
        </div>

        <SocialBanner />

        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {GAME_ORDER.map((game) => {
            const meta = GAMES[game];
            const list = puzzleList(mode, game) as { id: string }[];
            const dailies = todaysDailies(mode, game);
            const daily = dailies.hard;
            const stats = getStats(mode, game);
            const doneToday = DIFFICULTIES.filter((d) => stats.results[dailies[d]]).length;
            const playedCount = stats.played + getStats(mode, game, true).played;
            // archive puzzles first, then endless generated rounds, so a game never runs out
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
                  <p className="mt-1 flex-1 text-sm text-neutral-600 dark:text-neutral-400">{BLURB[game][mode]}</p>
                  <div className="mt-3 flex items-center gap-3 text-xs text-neutral-500">
                    <span>
                      🔥 {displayStreak(stats)} day streak
                    </span>
                    <span>{playedCount} played</span>
                    <span className={doneToday === 3 ? 'font-semibold text-hit' : ''}>{doneToday}/3 dailies today</span>
                  </div>
                  {/* three dailies a day, one per level, each a different puzzle */}
                  <div className="mt-4 grid grid-cols-3 gap-1.5" role="group" aria-label={`Today’s ${meta.name[mode]} dailies`}>
                    {DIFFICULTIES.map((d) => {
                      const id = dailies[d];
                      const result = stats.results[id];
                      const started = !result && readJSON<unknown>(`board:${id}`, null) !== null;
                      return (
                        <button
                          key={d}
                          onClick={() => play(id)}
                          aria-label={`${DIFFICULTY_LABEL[d]} daily${result ? (result.won ? ', solved' : ', finished') : started ? ', in progress' : ''}`}
                          className={`flex items-center justify-center gap-1 rounded-full py-2.5 text-sm font-bold transition-opacity ${
                            result
                              ? 'border border-rule bg-neutral-100 text-neutral-600 dark:border-rule-dark dark:bg-neutral-800 dark:text-neutral-300'
                              : 'bg-ink text-white hover:opacity-90 dark:bg-white dark:text-ink'
                          }`}
                        >
                          {result ? <Check size={15} /> : null}
                          {DIFFICULTY_LABEL[d]}
                          {started && '…'}
                        </button>
                      );
                    })}
                  </div>
                  <button
                    onClick={() => play(list.find((p) => !stats.results[p.id] && p.id !== daily)?.id ?? newUnlimitedId(mode, game))}
                    className="mt-2 flex items-center justify-center gap-1.5 rounded-full border border-ink py-2 text-sm font-bold whitespace-nowrap hover:bg-neutral-100 dark:border-neutral-400 dark:hover:bg-neutral-800"
                    title="Another puzzle: unplayed archive puzzles first, then endless new rounds"
                  >
                    <InfinityIcon size={16} /> Play more
                  </button>
                </div>
              </article>
            );
          })}
        </div>

        <footer className="mt-12 border-t border-rule pt-6 text-center text-xs text-neutral-500 dark:border-rule-dark">
          Stats, streaks and progress are saved separately for each mode and synced to your account. Every game has three dailies a day, Easy, Medium and Hard, each a different puzzle, and each one scores (harder ones score more). Only dailies count toward leaderboards. “Play more” is for practice: the archive, then endless new rounds. An independent fan project inspired by daily newspaper puzzles.
          <div className="mt-4">
            <FeedbackButton className="inline-flex items-center gap-1.5 rounded-full border border-ink px-4 py-2 text-sm font-semibold text-ink hover:bg-neutral-100 dark:border-neutral-300 dark:text-white dark:hover:bg-neutral-800" />
          </div>
        </footer>
        <Tips />
      </div>
    </div>
  );
}
