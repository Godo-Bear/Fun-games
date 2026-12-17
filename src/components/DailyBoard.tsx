import type { Mode } from '../data/types';
import { MODE_LABEL } from '../data';
import { useCallback, useEffect, useState } from 'react';
import { CalendarDays, ChevronRight, Globe2, RefreshCw } from 'lucide-react';

import { useApp } from '../lib/app';
import { formatDate, todayNumber } from '../lib/daily';
import { fetchDailyBoard, useSocial, type DailyBoard } from '../lib/social';

const MEDALS = ['🥇', '🥈', '🥉'];

/** Loads a day's global leaderboard, refreshing every 30 seconds while shown. */
function useDailyBoard(day: number) {
  const [board, setBoard] = useState<DailyBoard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    fetchDailyBoard(day)
      .then((b) => {
        setBoard(b);
        setError(null);
      })
      .catch((e) => setError((e as Error).message));
  }, [day]);
  useEffect(() => {
    load();
    const t = window.setInterval(load, 30000);
    window.addEventListener('dailyfiling:social', load);
    return () => {
      window.clearInterval(t);
      window.removeEventListener('dailyfiling:social', load);
    };
  }, [load]);
  return { board, error, reload: load };
}

const dateFor = (day: number) => {
  const d = new Date();
  d.setDate(d.getDate() + day - todayNumber());
  return formatDate(d);
};

/** Full page: Today / Yesterday, filter by mode. Open to everyone. */
export function DailyLeaderboard() {
  const { go } = useApp();
  const { auth, me } = useSocial();
  const hidden = !!me?.user.hidden;
  const [offset, setOffset] = useState(0);
  const [scope, setScope] = useState<'all' | Mode>('all');
  const day = todayNumber() - offset;
  const { board, error, reload } = useDailyBoard(day);
  const rows = (board?.entries ?? [])
    .map((e) => ({ ...e, shown: scope === 'all' ? e.points : e[scope] }))
    .filter((e) => scope === 'all' || e.shown > 0)
    .sort((a, b) => b.shown - a.shown || b.won - a.won);
  const myIndex = auth ? rows.findIndex((r) => r.id === auth.user.id) : -1;

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 font-serif text-3xl font-black">
          <Globe2 size={26} /> Daily leaderboard
        </h2>
        <div className="inline-flex rounded-full border border-rule p-0.5 text-xs font-semibold dark:border-rule-dark">
          {[0, 1].map((o) => (
            <button key={o} onClick={() => setOffset(o)} className={`rounded-full px-3 py-1 ${offset === o ? 'bg-ink text-white dark:bg-white dark:text-ink' : ''}`}>
              {o === 0 ? 'Today' : 'Yesterday'}
            </button>
          ))}
        </div>
      </div>
      <p className="mb-4 flex items-center gap-1.5 text-sm text-neutral-600 dark:text-neutral-400">
        <CalendarDays size={14} /> {dateFor(day)} · everyone’s points from that day’s daily puzzles (first attempt only)
        <button onClick={reload} className="ml-1 rounded-full p-1 hover:bg-neutral-200 dark:hover:bg-neutral-800" aria-label="Refresh leaderboard">
          <RefreshCw size={13} />
        </button>
      </p>
      <div className="mb-4 inline-flex whitespace-nowrap rounded-full border border-rule p-0.5 text-xs font-semibold dark:border-rule-dark">
        {(['all', 'medtech', 'general'] as const).map((s) => (
          <button key={s} onClick={() => setScope(s)} className={`rounded-full px-3 py-1 ${scope === s ? 'bg-ink text-white dark:bg-white dark:text-ink' : ''}`}>
            {s === 'all' ? 'All' : <>{MODE_LABEL[s].emoji} <span className="sm:hidden">{s === 'medtech' ? 'MedTech' : 'General'}</span><span className="hidden sm:inline">{MODE_LABEL[s].short}</span></>}
          </button>
        ))}
      </div>

      {!auth && (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-lg bg-[#f0eefa] p-4 text-sm dark:bg-[#2b2740]">
          <span className="flex-1">Want your name on the board? Create a free account. Today’s dailies you’ve already played count too.</span>
          <button onClick={() => go('#/login')} className="rounded-full bg-ink px-4 py-2 font-bold text-white dark:bg-white dark:text-ink">
            Sign up
          </button>
        </div>
      )}
      {auth && hidden && (
        <div className="mb-4 rounded-lg bg-[#f0eefa] p-4 text-sm dark:bg-[#2b2740]">
          You’re hidden from this board, so nobody else sees your name or scores.{' '}
          <button className="font-semibold underline" onClick={() => go('#/profile')}>
            Change this in your profile
          </button>
          .
        </div>
      )}
      {auth && !hidden && myIndex < 0 && offset === 0 && (
        <div className="mb-4 rounded-lg bg-[#f0eefa] p-4 text-sm dark:bg-[#2b2740]">
          You’re not on today’s board yet.{' '}
          <button className="font-semibold underline" onClick={() => go('#/')}>
            Play a daily puzzle
          </button>{' '}
          to get on it.
        </div>
      )}

      {error ? (
        <p className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800 dark:border-red-800 dark:bg-red-950 dark:text-red-200">{error}</p>
      ) : !board ? (
        <p className="py-10 text-center text-neutral-500">Loading…</p>
      ) : rows.length === 0 ? (
        <p className="rounded-xl border-2 border-dashed border-rule p-10 text-center text-neutral-500 dark:border-rule-dark">
          No scores yet{offset === 0 ? ' — be the first!' : '.'}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-rule dark:border-rule-dark">
          <table className="w-full text-sm">
            <thead className="bg-neutral-100 text-left text-xs tracking-wider text-neutral-600 uppercase dark:bg-neutral-800 dark:text-neutral-400">
              <tr>
                <th className="px-3 py-2">#</th>
                <th className="px-3 py-2">Player</th>
                <th className="px-3 py-2 text-right">Points</th>
                <th className="px-3 py-2 text-right">Solved</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.id} className={`border-t border-rule dark:border-rule-dark ${i === myIndex ? 'bg-[#fff7d6] dark:bg-[#3b3520]' : ''}`}>
                  <td className="px-3 py-2.5 font-bold">{MEDALS[i] ?? i + 1}</td>
                  <td className="px-3 py-2.5 font-semibold">
                    {r.username} {i === myIndex && <span className="text-xs font-normal text-neutral-500">(you)</span>}
                  </td>
                  <td className="px-3 py-2.5 text-right text-base font-bold tabular-nums">{r.shown}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">
                    {r.won}/{r.played}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-3 text-xs text-neutral-500">
        There are 14 daily puzzles (seven games in each mode), so the most anyone can score in a day is about 780 points. The board resets at midnight your time.
      </p>
    </div>
  );
}

/** Compact hub card: today's top 3 and your place. */
export function DailyBoardCard() {
  const { go } = useApp();
  const { auth } = useSocial();
  const { board } = useDailyBoard(todayNumber());
  const rows = board?.entries ?? [];
  const myIndex = auth ? rows.findIndex((r) => r.id === auth.user.id) : -1;
  return (
    <button
      onClick={() => go('#/daily')}
      className="group flex w-full items-center gap-4 rounded-xl bg-gradient-to-br from-[#a7d6ce] to-[#9cc2f5] p-5 text-left text-ink shadow-sm transition-shadow hover:shadow-lg"
    >
      <Globe2 size={40} strokeWidth={1.6} className="shrink-0" />
      <div className="min-w-0 flex-1">
        <div className="text-xs font-bold tracking-widest uppercase opacity-70">Everyone · today</div>
        <div className="font-serif text-xl leading-tight font-black sm:text-2xl lg:text-xl xl:text-2xl">Daily leaderboard</div>
        <div className="text-sm font-semibold">
          {myIndex >= 0
            ? `You’re ${MEDALS[myIndex] ?? `#${myIndex + 1}`} of ${rows.length} with ${rows[myIndex].points} pts`
            : rows.length
              ? `${rows.length} player${rows.length === 1 ? '' : 's'} so far — ${auth ? 'play a daily!' : 'sign up to join'}`
              : 'No scores yet today — be the first!'}
        </div>
      </div>
      {rows.length > 0 && (
        <ol className="hidden w-40 shrink-0 space-y-0.5 text-sm sm:block">
          {rows.slice(0, 3).map((r, i) => (
            <li key={r.id} className={`flex justify-between gap-4 ${i === myIndex ? 'font-bold' : ''}`}>
              <span className="truncate">
                {MEDALS[i]} {r.username}
              </span>
              <span className="tabular-nums">{r.points}</span>
            </li>
          ))}
        </ol>
      )}
      <ChevronRight className="shrink-0 transition-transform group-hover:translate-x-1" />
    </button>
  );
}
