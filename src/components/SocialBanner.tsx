import { useEffect, useState } from 'react';
import { ChevronRight, Plus, Swords, Trophy, UserCircle2, UserPlus, Users } from 'lucide-react';
import { useApp } from '../lib/app';
import { challengeState, fetchGroup, refreshMe, getActiveGroupCode, joinGroup, notificationCount, rankGroup, useSocial, type GroupView } from '../lib/social';
import { useToast } from './Toast';
import { DailyBoardCard } from './DailyBoard';

const MEDALS = ['🥇', '🥈', '🥉'];

/** Header buttons on the hub: Groups, Friends (with badge) and account. */
export function SocialNav() {
  const { go } = useApp();
  const { auth, me } = useSocial();
  const badge = notificationCount();
  const pill = 'relative flex shrink-0 items-center whitespace-nowrap gap-1.5 rounded-full border border-ink px-3 py-1 font-semibold hover:bg-ink hover:text-white dark:border-neutral-400 dark:hover:bg-white dark:hover:text-ink';
  return (
    <>
      <button onClick={() => go('#/groups')} className={pill}>
        <Users size={14} /> <span className="hidden sm:inline">Groups</span>
      </button>
      <button onClick={() => go(me?.incoming.length ? '#/friends' : badge ? '#/challenges' : '#/friends')} className={pill} aria-label={`Friends${badge ? ` (${badge} new)` : ''}`}>
        <UserPlus size={14} /> <span className="hidden sm:inline">Friends</span>
        {badge > 0 && <span className="absolute -top-1.5 -right-1.5 min-w-5 rounded-full bg-[#e5533d] px-1 text-center text-[11px] leading-5 text-white">{badge}</span>}
      </button>
      <button onClick={() => go(auth ? '#/profile' : '#/login')} className={auth ? pill : `${pill} bg-ink text-white dark:bg-white dark:text-ink`}>
        <UserCircle2 size={14} /> {auth ? <span className="max-w-24 truncate">{auth.user.username}</span> : 'Sign up'}
      </button>
    </>
  );
}

/** Prominent hub banner: challenges awaiting you, your group's standings, or a call to join one. */
export function SocialBanner() {
  const { go, play } = useApp();
  const toast = useToast();
  const { auth, me } = useSocial();
  const [group, setGroup] = useState<GroupView | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const activeCode = me ? getActiveGroupCode() : null;
  const signedIn = !!auth;

  // freshen friend requests & challenges whenever the hub opens
  useEffect(() => {
    if (signedIn) refreshMe().catch(() => {});
  }, [signedIn]);

  useEffect(() => {
    if (!activeCode) {
      setGroup(null);
      return;
    }
    let live = true;
    fetchGroup(activeCode)
      .then((g) => live && setGroup(g))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [activeCode, me]);

  const turns = me ? me.challenges.filter((c) => c.status === 'open' && challengeState(c, me.user.id).yourTurn) : [];

  const join = async () => {
    if (!auth) return go(`#/groups/${code}`);
    setBusy(true);
    try {
      const g = await joinGroup(code);
      toast(`Joined ${g.name}!`);
      setCode('');
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const rows = group ? rankGroup(group) : [];
  const myRank = me ? rows.findIndex((r) => r.id === me.user.id) : -1;

  return (
    <div className="mt-8 space-y-3">
      {turns.length > 0 && me && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl bg-[#fde7d9] p-4 dark:bg-[#4a2e1f]">
          <Swords size={28} className="shrink-0" />
          <div className="min-w-0 flex-1">
            <div className="font-bold">
              {turns.length === 1 ? `${challengeState(turns[0], me.user.id).otherName} challenged you!` : `${turns.length} challenges are waiting for you`}
            </div>
            <div className="text-sm opacity-80">Same puzzle, highest points wins.</div>
          </div>
          <button onClick={() => (turns.length === 1 ? play(turns[0].puzzleId) : go('#/challenges'))} className="rounded-full bg-ink px-5 py-2 text-sm font-bold text-white dark:bg-white dark:text-ink">
            {turns.length === 1 ? 'Play now' : 'See challenges'}
          </button>
        </div>
      )}

      <div className="grid gap-3 lg:grid-cols-2">
      {group && me ? (
        <button
          onClick={() => go(`#/groups/${group.code}`)}
          className="group flex w-full items-center gap-4 rounded-xl bg-gradient-to-br from-[#b4a7d6] to-[#f9df6d] p-5 text-left text-ink shadow-sm transition-shadow hover:shadow-lg"
        >
          <Trophy size={40} strokeWidth={1.6} className="shrink-0" />
          <div className="min-w-0 flex-1">
            <div className="text-xs font-bold tracking-widest uppercase opacity-70">Your group · {group.code}</div>
            <div className="font-serif text-2xl font-black">{group.name}</div>
            <div className="text-sm font-semibold">
              {myRank >= 0 ? `You’re ${MEDALS[myRank] ?? `#${myRank + 1}`} of ${rows.length} with ${rows[myRank].total} pts` : `${rows.length} players`}
            </div>
          </div>
          <ol className="hidden w-40 shrink-0 space-y-0.5 text-sm sm:block">
            {rows.slice(0, 3).map((r, i) => (
              <li key={r.id} className={`flex justify-between gap-4 ${r.id === me.user.id ? 'font-bold' : ''}`}>
                <span>
                  {MEDALS[i]} {r.name}
                </span>
                <span className="tabular-nums">{r.total}</span>
              </li>
            ))}
          </ol>
          <ChevronRight className="shrink-0 transition-transform group-hover:translate-x-1" />
        </button>
      ) : (
        <div className="flex flex-wrap items-center gap-4 rounded-xl bg-gradient-to-br from-[#b4a7d6] to-[#f9df6d] p-5 text-ink shadow-sm">
          <Users size={40} strokeWidth={1.6} className="shrink-0" />
          <div className="min-w-48 flex-1">
            <div className="font-serif text-2xl font-black">Play with your team</div>
            <div className="text-sm">Host a group or join with a code — one leaderboard, all six games, no time limit.</div>
          </div>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              join();
            }}
          >
            <input
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
              placeholder="CODE"
              aria-label="Group code"
              className="w-28 rounded-full border border-ink bg-white/80 px-3 py-2 text-center font-mono font-bold tracking-[0.2em] outline-none"
            />
            <button className="rounded-full bg-ink px-4 py-2 text-sm font-bold text-white disabled:opacity-40" disabled={busy || code.length !== 6}>
              Join
            </button>
          </form>
          <button onClick={() => go('#/groups')} className="flex items-center gap-1 rounded-full border border-ink px-4 py-2 text-sm font-bold hover:bg-white/50">
            <Plus size={16} /> Host
          </button>
        </div>
      )}
        <DailyBoardCard />
      </div>
    </div>
  );
}
