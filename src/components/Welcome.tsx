import { Globe2, Moon, Sun } from 'lucide-react';
import { GAMES, GAME_ORDER, MODE_LABEL } from '../data';
import { useApp } from '../lib/app';
import { formatDate } from '../lib/daily';
import { AuthForm } from './Clubhouse';
import { GameIcon } from './GameIcon';
import { ModeToggle } from './ModeToggle';

/** Shown instead of the puzzles until the player signs up or logs in. */
export function Welcome() {
  const { mode, setMode, dark, toggleDark, go } = useApp();
  return (
    <div className="min-h-dvh">
      <header className="border-b border-ink dark:border-neutral-600">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-2 text-xs">
          <span className="font-semibold tracking-wide text-neutral-600 dark:text-neutral-400">{formatDate()}</span>
          <div className="flex items-center gap-1">
            <button
              onClick={() => go('#/daily')}
              className="flex items-center gap-1.5 rounded-full border border-ink px-3 py-1 font-semibold whitespace-nowrap hover:bg-ink hover:text-white dark:border-neutral-400 dark:hover:bg-white dark:hover:text-ink"
            >
              <Globe2 size={14} /> Today’s leaderboard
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
            {mode === 'medtech' ? 'Daily puzzles for the IP Australia & medtech crowd' : 'Daily puzzles for curious minds'}
          </p>
          <div className="mt-6 flex justify-center">
            <ModeToggle mode={mode} onChange={setMode} />
          </div>
        </div>

        <div className="mt-8 flex flex-wrap justify-center gap-2" aria-label="Games">
          {GAME_ORDER.map((g) => (
            <span key={g} className="flex items-center gap-1.5 rounded-full py-1 pr-3 pl-2 text-sm font-bold text-ink" style={{ background: dark ? GAMES[g].darkColor : GAMES[g].color }}>
              <GameIcon game={g} size={18} /> {GAMES[g].name[mode]}
            </span>
          ))}
        </div>

        <div className="mt-10">
          <AuthForm reason="Make a free account to play. It’s just a username and password, no email. Your account keeps your streaks, puts you on the daily leaderboard, and lets you join groups and challenge friends." />
        </div>
      </div>
    </div>
  );
}
