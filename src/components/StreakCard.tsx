import { Flame, Snowflake } from 'lucide-react';
import { useSocial } from '../lib/social';
import { dailyStreak, FREEZE_EVERY, MAX_FREEZES } from '../lib/streak';

/** Home-page streak: days in a row with at least one daily puzzle played. */
export function StreakCard() {
  const { me } = useSocial();
  const s = dailyStreak(me);
  const lit = s.current > 0;
  const message = !lit
    ? s.best > 0
      ? `Your best was ${s.best} days. Play any daily to start a new streak.`
      : 'Play any daily puzzle to start a streak.'
    : s.playedToday
      ? s.next
        ? `${s.next - s.current} more day${s.next - s.current === 1 ? '' : 's'} to the ${s.next}-day badge.`
        : 'Legendary. Keep it going!'
      : 'Play a daily today to keep it going!';
  return (
    <div className="mx-auto mt-5 flex max-w-md items-center gap-3 rounded-2xl border border-rule bg-white px-4 py-3 text-left dark:border-rule-dark dark:bg-night-2" aria-label="Daily streak">
      <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${lit ? 'bg-gradient-to-b from-[#ffb347] to-[#ff5e3a] text-white' : 'bg-neutral-200 text-neutral-500 dark:bg-neutral-700'}`}>
        <Flame size={24} className={lit && !s.playedToday ? 'animate-pulse' : ''} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-x-2">
          <span className="font-serif text-xl font-black tabular-nums">
            {s.current} day{s.current === 1 ? '' : 's'}
          </span>
          <span className="text-xs text-neutral-500">daily streak{s.best > s.current ? ` · best ${s.best}` : ''}</span>
        </div>
        <p className="text-xs text-neutral-600 dark:text-neutral-400">{message}</p>
      </div>
      <span
        className="flex shrink-0 items-center gap-0.5 rounded-full bg-[#e3f2fd] px-2 py-1 text-xs font-bold text-[#1565c0] dark:bg-[#123047] dark:text-[#90caf9]"
        title={`Streak freezes: each saves your streak if you miss a day. You earn one every ${FREEZE_EVERY} days in a row (up to ${MAX_FREEZES}).`}
        aria-label={`${s.freezes} streak freeze${s.freezes === 1 ? '' : 's'}`}
      >
        <Snowflake size={13} /> {s.freezes}
      </span>
    </div>
  );
}
