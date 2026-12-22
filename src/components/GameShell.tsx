import { useEffect, useState, type ReactNode } from 'react';
import { ArrowLeft, BarChart3, Flag, Infinity as InfinityIcon, Globe2, Swords, Users, CalendarDays, Check, ChevronRight, CircleHelp, Library, Moon, Share2, Sparkles, Sun, X } from 'lucide-react';
import type { GameId, Mode } from '../data/types';
import { FeedbackButton } from './Feedback';
import { GAMES, MODE_LABEL, puzzleList } from '../data';
import { startDifficulty, todaysDailies, todaysDailyAt, todaysDailyId } from '../lib/dailyId';
import { DIFFICULTIES, DIFFICULTY_LABEL, POINT_FACTOR, useDifficulty, type Difficulty } from '../lib/difficulty';
import { GameIcon } from './GameIcon';
import { useApp } from '../lib/app';
import { displayStreak, getStats, type GameStats } from '../lib/stats';
import { formatDate, formatTime } from '../lib/daily';
import { readJSON, writeJSON } from '../lib/storage';
import { Modal } from './Modal';
import { challengeState, pointsFor, useSocial } from '../lib/social';
import { isUnlimited, newUnlimitedId } from '../lib/unlimited';
import { isAiId } from '../lib/aiPool';
import { useToast } from './Toast';

interface Props {
  game: GameId;
  mode: Mode;
  puzzleId: string;
  index: number;
  isDaily: boolean;
  howTo: ReactNode;
  /** Share text, available once the puzzle is finished */
  share: string | null;
  resultTitle?: string;
  resultText?: ReactNode;
  statsOpen: boolean;
  setStatsOpen: (open: boolean) => void;
  headerExtra?: ReactNode;
  /** Shown while the puzzle is still being played: ends it, shows the answer and counts as a loss */
  onGiveUp?: () => void;
  children: ReactNode;
}

const DISTRIBUTION: Record<GameId, { label: string; buckets: string[]; bucket: (score: number) => number } | null> = {
  wordle: { label: 'Guess distribution', buckets: ['1', '2', '3', '4', '5', '6', '7+'], bucket: (s) => Math.min(6, s - 1) },
  connections: { label: 'Mistakes in wins', buckets: ['0', '1', '2', '3', '4+'], bucket: (s) => Math.min(4, s) },
  strands: { label: 'Hints used', buckets: ['0', '1', '2', '3+'], bucket: (s) => Math.min(3, s) },
  mini: null,
  inventors: { label: 'Mistakes in wins', buckets: ['0', '1', '2', '3', '4+'], bucket: (s) => Math.min(4, s) },
  clues: { label: 'Guesses used', buckets: ['1', '2', '3', '4', '5', '6+'], bucket: (s) => Math.min(5, s - 1) },
  claims: { label: 'Checks used', buckets: ['1', '2', '3', '4', '5+'], bucket: (s) => Math.min(4, s - 1) },
};

export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.share && /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent)) {
      await navigator.share({ text });
      return true;
    }
  } catch {
    /* fall through to clipboard */
  }
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  }
}

function useCountdown() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(t);
  }, []);
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const s = Math.max(0, Math.floor((next.getTime() - now.getTime()) / 1000));
  const hh = Math.floor(s / 3600);
  const mm = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  return `${hh.toString().padStart(2, '0')}:${mm.toString().padStart(2, '0')}:${ss.toString().padStart(2, '0')}`;
}

function StatsBody({ stats, game, highlight }: { stats: GameStats; game: GameId; highlight?: number }) {
  const dist = DISTRIBUTION[game];
  const results = Object.values(stats.results);
  const winPct = stats.played ? Math.round((stats.wins / stats.played) * 100) : 0;
  const counts = dist ? dist.buckets.map((_, i) => results.filter((r) => r.won && dist.bucket(r.score) === i).length) : [];
  const max = Math.max(1, ...counts);
  const times = results.filter((r) => r.won).map((r) => r.score);
  const items: [string, string | number][] =
    game === 'mini'
      ? [
          ['Solved', stats.wins],
          ['Best time', times.length ? formatTime(Math.min(...times)) : '—'],
          ['Avg time', times.length ? formatTime(Math.round(times.reduce((a, b) => a + b, 0) / times.length)) : '—'],
          ['Streak', displayStreak(stats)],
        ]
      : [
          ['Played', stats.played],
          ['Win %', winPct],
          ['Current streak', displayStreak(stats)],
          ['Max streak', stats.maxStreak],
        ];
  return (
    <div>
      <h3 className="mb-2 text-xs font-bold tracking-widest uppercase">Statistics</h3>
      <div className="grid grid-cols-4 gap-2 text-center">
        {items.map(([label, value]) => (
          <div key={label}>
            <div className="text-3xl font-light tabular-nums">{value}</div>
            <div className="text-[11px] leading-tight text-neutral-600 dark:text-neutral-400">{label}</div>
          </div>
        ))}
      </div>
      {dist && (
        <div className="mt-6">
          <h3 className="mb-2 text-xs font-bold tracking-widest uppercase">{dist.label}</h3>
          {dist.buckets.map((b, i) => (
            <div key={b} className="mb-1 flex items-center gap-2 text-sm">
              <span className="w-5 text-right tabular-nums">{b}</span>
              <div
                className={`flex h-5 min-w-6 items-center justify-end rounded-sm px-1.5 text-xs font-bold text-white transition-all duration-500 ${
                  highlight === i ? 'bg-hit' : 'bg-miss dark:bg-neutral-600'
                }`}
                style={{ width: `${Math.max(7, (counts[i] / max) * 100)}%` }}
              >
                {counts[i]}
              </div>
            </div>
          ))}
        </div>
      )}
      <p className="mt-4 text-xs text-neutral-500">Stats and streaks are tracked separately for each mode. Streaks count daily puzzles only.</p>
    </div>
  );
}

function ArchiveDrawer({ open, onClose, game, mode, current }: { open: boolean; onClose: () => void; game: GameId; mode: Mode; current: string }) {
  const { play } = useApp();
  if (!open) return null;
  const list = puzzleList(mode, game) as { id: string; title?: string; clue?: string }[];
  const stats = getStats(mode, game);
  const todayId = todaysDailyId(mode, game);
  return (
    <div className="animate-fade-in fixed inset-0 z-50 bg-black/30" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <aside className="animate-slide-in-right absolute top-0 right-0 flex h-full w-full max-w-sm flex-col border-l border-rule bg-paper shadow-2xl dark:border-rule-dark dark:bg-night-2">
        <div className="flex items-center justify-between border-b border-rule px-5 py-4 dark:border-rule-dark">
          <div>
            <div className="text-xs font-bold tracking-widest text-neutral-500 uppercase">Practice & Archive</div>
            <div className="font-serif text-xl font-black">{GAMES[game].name[mode]}</div>
          </div>
          <button onClick={onClose} className="rounded-full p-1 hover:bg-neutral-200 dark:hover:bg-neutral-800" aria-label="Close archive">
            <X size={22} />
          </button>
        </div>
        <ul className="flex-1 overflow-y-auto p-3">
          <li>
            <button
              onClick={() => {
                play(newUnlimitedId(mode, game));
                onClose();
              }}
              className="mb-3 flex w-full items-center justify-center gap-2 rounded-lg bg-ink px-3 py-2.5 text-sm font-bold text-white dark:bg-white dark:text-ink"
            >
              <InfinityIcon size={16} /> New unlimited round
            </button>
          </li>
          {list.map((p, i) => {
            const result = stats.results[p.id];
            const inProgress = !result && readJSON<unknown>(`board:${p.id}`, null) !== null;
            return (
              <li key={p.id}>
                <button
                  onClick={() => {
                    play(p.id);
                    onClose();
                  }}
                  className={`mb-1.5 flex w-full items-center gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors hover:border-ink dark:hover:border-neutral-300 ${
                    p.id === current ? 'border-ink bg-white dark:border-neutral-300 dark:bg-neutral-800' : 'border-rule bg-white/60 dark:border-rule-dark dark:bg-transparent'
                  }`}
                >
                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                      result ? (result.won ? 'bg-hit text-white' : 'bg-miss text-white') : inProgress ? 'bg-near text-white' : 'bg-neutral-200 dark:bg-neutral-700'
                    }`}
                  >
                    {result ? result.won ? <Check size={16} /> : <X size={16} /> : i + 1}
                  </span>
                  <span className="flex-1">
                    <span className="block text-sm font-bold">
                      No. {i + 1}
                      {p.id === todayId && <span className="ml-2 rounded bg-ink px-1.5 py-0.5 text-[10px] tracking-wider text-white uppercase dark:bg-white dark:text-ink">Today</span>}
                    </span>
                    <span className="block text-xs text-neutral-500">
                      {result ? (result.won ? 'Solved' : 'Not solved') : inProgress ? 'In progress' : 'Not started'}
                      {p.title ? ` · ${p.title}` : ''}
                    </span>
                  </span>
                  <ChevronRight size={18} className="text-neutral-400" />
                </button>
              </li>
            );
          })}
        </ul>
      </aside>
    </div>
  );
}

/** After a daily: today's other levels for this game, each a different puzzle worth more points. */
function MoreDailies({ mode, game, current, results, onPlay }: { mode: Mode; game: GameId; current: string; results: GameStats['results']; onPlay: (id: string) => void }) {
  const dailies = todaysDailies(mode, game);
  const left = DIFFICULTIES.filter((d) => dailies[d] !== current && !results[dailies[d]]);
  if (!left.length) return <p className="mb-5 text-center text-sm font-semibold">🎉 You’ve played all three of today’s dailies for this game.</p>;
  return (
    <div className="mb-5">
      <div className="mb-2 text-xs font-bold tracking-widest uppercase">More dailies today</div>
      <div className="flex gap-2">
        {left.map((d) => (
          <button key={d} onClick={() => onPlay(dailies[d])} className="flex flex-1 flex-col items-center rounded-lg border border-ink py-2 font-bold hover:bg-neutral-100 dark:border-neutral-300 dark:hover:bg-neutral-800">
            {DIFFICULTY_LABEL[d]} daily
            <span className="text-xs font-normal text-neutral-500">new puzzle · {Math.round(POINT_FACTOR[d] * 100)}% points</span>
          </button>
        ))}
      </div>
    </div>
  );
}

export function GameShell(props: Props) {
  const { game, mode, puzzleId, index, isDaily, howTo, share, resultTitle, resultText, statsOpen, setStatsOpen, headerExtra, onGiveUp, children } = props;
  const { goHub, dark, toggleDark, setMode, playDaily, play, go } = useApp();
  const { me } = useSocial();
  const toast = useToast();
  const [helpOpen, setHelpOpen] = useState(() => !readJSON<boolean>(`seenHelp:${game}`, false));
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [giveUpOpen, setGiveUpOpen] = useState(false);
  const unlimited = !isDaily && isUnlimited(puzzleId);
  // the level this board is played on (fixed when it was started; a fresh board uses the current choice)
  useDifficulty(); // re-render when the practice level changes
  const level: Difficulty = readJSON<{ difficulty?: Difficulty } | null>(`board:${puzzleId}`, null)?.difficulty ?? (readJSON<unknown>(`board:${puzzleId}`, null) ? 'hard' : startDifficulty(puzzleId));
  const [stats, setStats] = useState(() => getStats(mode, game, unlimited));
  const countdown = useCountdown();

  useEffect(() => {
    const refresh = () => setStats(getStats(mode, game, unlimited));
    refresh();
    window.addEventListener('dailyfiling:stats', refresh);
    window.addEventListener('dailyfiling:unlimited', refresh);
    return () => {
      window.removeEventListener('dailyfiling:stats', refresh);
      window.removeEventListener('dailyfiling:unlimited', refresh);
    };
  }, [mode, game, statsOpen, unlimited]);

  const closeHelp = () => {
    setHelpOpen(false);
    writeJSON(`seenHelp:${game}`, true);
  };

  const list = puzzleList(mode, game) as { id: string }[];
  const nextPuzzle = list.find((p) => !stats.results[p.id] && p.id !== puzzleId);
  const result = stats.results[puzzleId];
  const dist = DISTRIBUTION[game];
  const otherMode: Mode = mode === 'medtech' ? 'general' : 'medtech';
  const meta = GAMES[game];
  const challenge = me?.challenges.find((c) => c.puzzleId === puzzleId && c.status !== 'declined');
  const cs = challenge && me ? challengeState(challenge, me.user.id) : null;

  const iconBtn = 'rounded-full p-1.5 sm:p-2 text-ink hover:bg-neutral-200/70 dark:text-neutral-100 dark:hover:bg-neutral-800';

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-30 border-b border-rule bg-paper/95 backdrop-blur dark:border-rule-dark dark:bg-night/95">
        <div className="mx-auto flex h-14 max-w-5xl items-center gap-1 px-2 sm:px-4">
          <button onClick={goHub} className={`${iconBtn} flex items-center gap-1`} aria-label="Back to puzzle hub">
            <ArrowLeft size={22} />
          </button>
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-ink" style={{ background: dark ? meta.darkColor : meta.color }} aria-hidden>
              <GameIcon game={game} size={20} />
            </span>
            <h1 className="truncate font-serif text-xl font-black sm:text-2xl">{meta.name[mode]}</h1>
            <button
              onClick={() => {
                setMode(otherMode);
                if (unlimited) play(newUnlimitedId(otherMode, game));
                else if (isDaily) play(todaysDailyAt(otherMode, game, level)); // same level in the other mode
                else playDaily(otherMode, game);
              }}
              className="ml-1 hidden shrink-0 items-center gap-1 rounded-full border border-rule px-2.5 py-0.5 text-xs font-semibold hover:border-ink sm:inline-flex dark:border-rule-dark dark:hover:border-neutral-300"
              title={`Switch to ${MODE_LABEL[otherMode].short}`}
            >
              {MODE_LABEL[mode].emoji} {MODE_LABEL[mode].short}
            </button>
          </div>
          {headerExtra}
          {onGiveUp && (
            <button onClick={() => setGiveUpOpen(true)} className={iconBtn} aria-label="Give up" title="Give up">
              <Flag size={22} />
            </button>
          )}
          <button onClick={() => setHelpOpen(true)} className={iconBtn} aria-label="How to play">
            <CircleHelp size={22} />
          </button>
          <button onClick={() => setStatsOpen(true)} className={iconBtn} aria-label="Statistics">
            <BarChart3 size={22} />
          </button>
          <button onClick={() => setArchiveOpen(true)} className={iconBtn} aria-label="Practice and archive">
            <Library size={22} />
          </button>
          <button onClick={toggleDark} className={iconBtn} aria-label="Toggle dark mode">
            {dark ? <Sun size={22} /> : <Moon size={22} />}
          </button>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-2 px-4 pt-3 text-xs text-neutral-600 dark:text-neutral-400">
        <span className="flex items-center gap-1.5">
          <CalendarDays size={14} />
          {!isDaily && isAiId(puzzleId) ? (
            <>
              <Sparkles size={14} className="shrink-0" /> <strong className="whitespace-nowrap text-ink dark:text-white">Fresh AI puzzle</strong> · just for fun
            </>
          ) : unlimited ? (
            <>
              <InfinityIcon size={14} /> <strong className="text-ink dark:text-white">Unlimited</strong> · round {stats.played + (result ? 0 : 1)} · just for fun
            </>
          ) : isDaily ? (
            <>
              <strong className="text-ink dark:text-white">Daily</strong> · {formatDate()}
              {/^(ai|d)-/.test(puzzleId) && <span className="hidden sm:inline"> · brand new today</span>}
            </>
          ) : (
            <>
              <strong className="text-ink dark:text-white">Practice</strong> · No. {index + 1}
            </>
          )}
          <span className="ml-1 shrink-0 rounded bg-neutral-200 px-1.5 py-0.5 text-[10px] font-bold tracking-wider text-ink uppercase dark:bg-neutral-700 dark:text-white" title="Difficulty for this puzzle">
            {DIFFICULTY_LABEL[level]}
          </span>
        </span>
        {unlimited ? (
          <button onClick={() => play(newUnlimitedId(mode, game))} className="font-semibold underline underline-offset-2">
            New puzzle
          </button>
        ) : !isDaily ? (
          <button onClick={() => play(todaysDailyAt(mode, game))} className="font-semibold underline underline-offset-2">
            Go to today’s puzzle
          </button>
        ) : (
          <button onClick={() => setArchiveOpen(true)} className="font-semibold underline underline-offset-2">
            Play more
          </button>
        )}
      </div>

      {cs && challenge && (
        <div className="mx-auto mt-3 w-full max-w-5xl px-4">
          <button
            onClick={() => go('#/challenges')}
            className="flex w-full items-center gap-2 rounded-lg bg-[#fde7d9] px-4 py-2.5 text-left text-sm dark:bg-[#4a2e1f]"
          >
            <Swords size={18} className="shrink-0" />
            <span className="flex-1">
              <strong>Challenge vs {cs.otherName}</strong> · {cs.yourTurn ? 'your first attempt counts — good luck!' : cs.label}
              {cs.mine && cs.theirs && ` (${cs.mine.points}–${cs.theirs.points})`}
            </span>
          </button>
        </div>
      )}

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-2 pb-4 sm:px-4">{children}</main>

      <Modal open={giveUpOpen && !!onGiveUp} onClose={() => setGiveUpOpen(false)} title="Give up?">
        <p className="text-[15px] leading-relaxed">
          You’ll see the answer, and this puzzle counts as a loss (0 points{isDaily ? '. Unless you win another of today’s dailies for this game, it ends your streak' : ''}).
        </p>
        <div className="mt-6 flex gap-3">
          <button onClick={() => setGiveUpOpen(false)} className="flex-1 rounded-full border border-ink py-3 font-bold dark:border-neutral-300">
            Keep trying
          </button>
          <button
            onClick={() => {
              setGiveUpOpen(false);
              onGiveUp?.();
            }}
            className="flex flex-1 items-center justify-center gap-2 rounded-full bg-ink py-3 font-bold text-white dark:bg-white dark:text-ink"
          >
            <Flag size={18} /> Give up
          </button>
        </div>
      </Modal>

      <Modal open={helpOpen} onClose={closeHelp} title="How to play" wide>
        <div className="space-y-3 text-[15px] leading-relaxed">{howTo}</div>
        <button onClick={closeHelp} className="mt-6 w-full rounded-full bg-ink py-3 font-bold text-white dark:bg-white dark:text-ink">
          Let’s play
        </button>
      </Modal>

      <Modal open={statsOpen} onClose={() => setStatsOpen(false)} title={result ? resultTitle ?? (result.won ? 'Well done!' : 'Next time!') : 'Statistics'} wide>
        {result && resultText && <div className="mb-5 text-[15px]">{resultText}</div>}
        {result && unlimited && (
          <div className="mb-5 flex items-center gap-2 rounded-lg bg-[#f0eefa] px-4 py-3 text-sm dark:bg-[#2b2740]">
            <InfinityIcon size={16} /> Practice rounds are just for fun. They don’t affect your streak or leaderboards.
          </div>
        )}
        {result && !unlimited && (
          <div className="mb-5 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-[#f0eefa] px-4 py-3 text-sm dark:bg-[#2b2740]">
            <strong className="text-lg">+{pointsFor(game, result)} pts</strong>
            {!isDaily ? (
              <span>Not a daily, so it doesn’t count toward leaderboards.</span>
            ) : me ? (
              me.groups.length ? (
                <span className="flex items-center gap-1">
                  <Users size={14} /> Counts towards {me.groups.map((g) => g.name).join(', ')}
                </span>
              ) : (
                <button className="underline" onClick={() => go('#/groups')}>
                  Join a group to compete with these points
                </button>
              )
            ) : (
              <button className="underline" onClick={() => go('#/login')}>
                Sign up to save points & challenge friends
              </button>
            )}
            {isDaily && (
              <button className="flex items-center gap-1 underline" onClick={() => go('#/daily')}>
                <Globe2 size={14} /> Today’s leaderboard
              </button>
            )}
            {cs && cs.mine && (
              <span className="flex items-center gap-1">
                <Swords size={14} /> {cs.theirs ? `${cs.label} (${cs.mine.points}–${cs.theirs.points})` : `Challenge sent — waiting for ${cs.otherName}`}
              </span>
            )}
          </div>
        )}
        {result && isDaily && <MoreDailies mode={mode} game={game} current={puzzleId} results={stats.results} onPlay={(id) => { setStatsOpen(false); play(id); }} />}
        <StatsBody stats={stats} game={game} highlight={result?.won && dist ? dist.bucket(result.score) : undefined} />
        {share && (
          <div className="mt-6 flex flex-col gap-3 border-t border-rule pt-5 sm:flex-row sm:items-center dark:border-rule-dark">
            {isDaily && (
              <div className="flex-1 text-center sm:text-left">
                <div className="text-xs font-bold tracking-widest uppercase">Next daily puzzle</div>
                <div className="text-2xl font-light tabular-nums">{countdown}</div>
              </div>
            )}
            <button
              onClick={async () => {
                const ok = await copyText(share);
                toast(ok ? 'Copied results to clipboard' : 'Could not copy');
              }}
              className="flex flex-1 items-center justify-center gap-2 rounded-full bg-hit py-3 font-bold text-white hover:brightness-105"
            >
              Share <Share2 size={18} />
            </button>
          </div>
        )}
        {result && unlimited && (
          <button
            onClick={() => {
              setStatsOpen(false);
              play(newUnlimitedId(mode, game));
            }}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-full bg-ink py-3 font-bold text-white dark:bg-white dark:text-ink"
          >
            <InfinityIcon size={18} /> Next round
          </button>
        )}
        {result && (
          <div className="mt-3 text-center">
            <FeedbackButton kind="puzzle" className="text-xs text-neutral-500 underline hover:text-ink dark:hover:text-white">
              Something wrong with this puzzle? Tell us
            </FeedbackButton>
          </div>
        )}
        {result && !unlimited && (
          <button
            onClick={() => {
              setStatsOpen(false);
              // unplayed archive puzzles first, then endless new rounds
              play(nextPuzzle?.id ?? newUnlimitedId(mode, game));
            }}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-full border border-ink py-3 font-bold hover:bg-neutral-100 dark:border-neutral-300 dark:hover:bg-neutral-800"
          >
            <InfinityIcon size={18} /> Play more
          </button>
        )}
      </Modal>

      <ArchiveDrawer open={archiveOpen} onClose={() => setArchiveOpen(false)} game={game} mode={mode} current={puzzleId} />
    </div>
  );
}
