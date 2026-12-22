import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import {
  ArrowLeft,
  Award,
  Check,
  Copy,
  Search,
  Eye,
  EyeOff,
  Crown,
  Globe2,
  KeyRound,
  LockKeyhole,
  LogOut,
  MessageCircle,
  Send,
  Trash2,
  Timer,
  Moon,
  Plus,
  RefreshCw,
  Sun,
  Swords,
  Trophy,
  UserCircle2,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { GameId, Mode } from '../data/types';
import { GAMES, GAME_ORDER, MODE_LABEL } from '../data';
import { GameIcon } from './GameIcon';
import { useApp } from '../lib/app';
import { getStats } from '../lib/stats';
import {
  challengeState,
  changePassword,
  createChallenge,
  createGroup,
  declineChallenge,
  fetchGroup,
  getActiveGroupCode,
  joinGroup,
  leaveGroup,
  logIn,
  logOut,
  notificationCount,
  rankGroup,
  refreshMe,
  removeFriend,
  respondFriend,
  fetchPlayers,
  fetchChat,
  sendChat,
  deleteChat,
  createRace,
  raceOutcome,
  sendFriendRequest,
  setLeaderboardHidden,
  setActiveGroupCode,
  signUp,
  useSocial,
  type ChallengeView,
  type FriendSummary,
  type GroupView,
  type Me,
  type ChatMessage,
  type RaceView,
} from '../lib/social';
import { readJSON, writeJSON } from '../lib/storage';
import { copyText } from './GameShell';
import { Modal } from './Modal';
import { FeedbackButton } from './Feedback';
import { AdminPanel } from './Admin';
import { RankBadge } from './RankBadge';
import { rankFor, TIERS } from '../lib/rank';
import { todayNumber } from '../lib/daily';
import { dailyStreak } from '../lib/streak';
import { useToast } from './Toast';
import { DailyLeaderboard } from './DailyBoard';

export type ClubTab = 'daily' | 'groups' | 'friends' | 'challenges' | 'profile' | 'login' | 'admin';

const MEDALS = ['🥇', '🥈', '🥉'];
const input = 'w-full rounded-full border border-ink bg-white px-5 py-3 outline-none focus:ring-2 focus:ring-[#b4a7d6] dark:border-neutral-500 dark:bg-night-2';
const primary = 'flex items-center justify-center gap-2 rounded-full bg-ink px-6 py-3 font-bold text-white disabled:opacity-40 dark:bg-white dark:text-ink';
const secondary = 'flex items-center justify-center gap-1.5 rounded-full border border-ink px-4 py-2 text-sm font-bold hover:bg-neutral-100 disabled:opacity-40 dark:border-neutral-400 dark:hover:bg-neutral-800';
const card = 'rounded-xl border border-rule bg-white p-5 dark:border-rule-dark dark:bg-night-2';

function useBusy() {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = useCallback(
    async <T,>(fn: () => Promise<T>, ok?: string | ((r: T) => string)) => {
      setBusy(true);
      setError(null);
      try {
        const r = await fn();
        if (ok) toast(typeof ok === 'string' ? ok : ok(r));
        return r;
      } catch (e) {
        setError((e as Error).message);
        return undefined;
      } finally {
        setBusy(false);
      }
    },
    [toast],
  );
  return { busy, error, setError, run };
}

const ErrorBox = ({ error }: { error: string | null }) =>
  error ? <div className="my-3 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800 dark:border-red-800 dark:bg-red-950 dark:text-red-200">{error}</div> : null;

// ---------------------------------------------------------------- auth
export function AuthForm({ reason }: { reason?: ReactNode }) {
  const [tab, setTab] = useState<'signup' | 'login'>('signup');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const { busy, error, setError, run } = useBusy();
  const { mode } = useApp();
  const placeholderName = mode === 'general' ? 'e.g. puzzle_pro' : 'e.g. patent_pro';

  const submit = (e: FormEvent) => {
    e.preventDefault();
    run(() => (tab === 'signup' ? signUp(username.trim(), password) : logIn(username.trim(), password)), tab === 'signup' ? `Welcome, ${username.trim()}! 🎉` : 'Signed in');
  };

  return (
    <section className="mx-auto max-w-md">
      <div className="text-center">
        <UserCircle2 size={56} strokeWidth={1.3} className="mx-auto" />
        <h2 className="mt-2 font-serif text-3xl font-black">{tab === 'signup' ? 'Create your player account' : 'Welcome back'}</h2>
        <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-400">
          {reason ?? 'Add friends, send head-to-head challenges, join group leaderboards and keep your stats across devices.'}
        </p>
      </div>
      <div className="mt-5 grid grid-cols-2 rounded-full border border-rule p-1 text-sm font-semibold dark:border-rule-dark">
        {(['signup', 'login'] as const).map((t) => (
          <button
            key={t}
            onClick={() => {
              setTab(t);
              setError(null);
            }}
            className={`rounded-full py-2 ${tab === t ? 'bg-ink text-white dark:bg-white dark:text-ink' : ''}`}
          >
            {t === 'signup' ? 'Sign up' : 'Log in'}
          </button>
        ))}
      </div>
      <form className="mt-4 space-y-3" onSubmit={submit}>
        <label className="block">
          <span className="mb-1 block text-xs font-bold tracking-widest text-neutral-500 uppercase">Username</span>
          <input
            className={input}
            value={username}
            onChange={(e) => setUsername(e.target.value.replace(/[^A-Za-z0-9_]/g, '').slice(0, 20))}
            placeholder={placeholderName}
            autoComplete="username"
            autoFocus
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-bold tracking-widest text-neutral-500 uppercase">Password</span>
          <input
            className={input}
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={tab === 'signup' ? 'At least 6 characters' : ''}
            autoComplete={tab === 'signup' ? 'new-password' : 'current-password'}
          />
        </label>
        <ErrorBox error={error} />
        <button className={`${primary} w-full`} disabled={busy || username.length < 3 || password.length < (tab === 'signup' ? 6 : 1)}>
          {busy ? 'One moment…' : tab === 'signup' ? 'Create account' : 'Log in'}
        </button>
      </form>
      {tab === 'signup' && (
        <p className="mt-4 text-center text-xs text-neutral-500">
          No email needed — just a username and password. There’s no password reset, so pick one you’ll remember. Your existing stats on this device come with you.
        </p>
      )}
    </section>
  );
}

// ---------------------------------------------------------------- groups
export function Leaderboard({ group, myId, compact }: { group: GroupView; myId?: string; compact?: boolean }) {
  const { mode } = useApp();
  useEffect(() => {
    if (myId && group.champion?.id === myId) writeJSON('wasChampion', true);
  }, [group.champion, myId]);
  const [scope, setScope] = useState<'all' | Mode>('all');
  const rows = useMemo(() => rankGroup(group, scope), [group, scope]);
  return (
    <div>
      {!compact && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 font-serif text-2xl font-black">
            <Trophy size={22} /> Leaderboard
          </h3>
          <div className="inline-flex rounded-full border border-rule p-0.5 text-xs font-semibold dark:border-rule-dark">
            {(['all', 'medtech', 'general'] as const).map((s) => (
              <button key={s} onClick={() => setScope(s)} className={`rounded-full px-3 py-1 ${scope === s ? 'bg-ink text-white dark:bg-white dark:text-ink' : ''}`}>
                {s === 'all' ? 'All modes' : `${MODE_LABEL[s].emoji} ${MODE_LABEL[s].short}`}
              </button>
            ))}
          </div>
        </div>
      )}
      {!compact && group.champion && group.members[group.champion.id] && (
        <p className="mb-3 rounded-lg bg-[#fff7d6] px-3 py-2 text-sm dark:bg-[#3b3520]">
          👑 <strong>{group.members[group.champion.id].name}</strong> was last week’s champion with {group.champion.points} daily points.
          {group.champion.id === myId && ' That’s you!'}
        </p>
      )}
      <div className="overflow-x-auto rounded-lg border border-rule dark:border-rule-dark">
        <table className="w-full text-sm">
          <thead className="bg-neutral-100 text-left text-xs tracking-wider text-neutral-600 uppercase dark:bg-neutral-800 dark:text-neutral-400">
            <tr>
              <th className="px-3 py-2">#</th>
              <th className="px-3 py-2">Player</th>
              <th className="px-3 py-2 text-right">Points</th>
              <th className="px-3 py-2 text-right">Solved</th>
              {!compact &&
                GAME_ORDER.map((g) => (
                  <th key={g} className="hidden px-2 py-2 text-right md:table-cell" title={GAMES[g].name[mode]}>
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded text-ink" style={{ background: GAMES[g].color }}>
                      <GameIcon game={g} size={16} />
                    </span>
                  </th>
                ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.id} className={`border-t border-rule dark:border-rule-dark ${r.id === myId ? 'bg-[#fff7d6] dark:bg-[#3b3520]' : ''}`}>
                <td className="px-3 py-2.5 font-bold">{MEDALS[i] ?? i + 1}</td>
                <td className="px-3 py-2.5 font-semibold">
                  {group.champion?.id === r.id && (
                    <span className="mr-1" title="Last week’s champion" aria-label="Last week’s champion">
                      👑
                    </span>
                  )}
                  {r.name}
                  <RankBadge rank={group.ranks?.[r.id]} short />
                  {r.id === group.hostId && <Crown size={14} className="ml-1 inline text-[#c9b458]" aria-label="Host" />}
                  {r.id === myId && <span className="ml-1 text-xs font-normal text-neutral-500">(you)</span>}
                </td>
                <td className="px-3 py-2.5 text-right text-base font-bold tabular-nums">{r.total}</td>
                <td className="px-3 py-2.5 text-right tabular-nums">
                  {r.wins}/{r.played}
                </td>
                {!compact &&
                  GAME_ORDER.map((g) => (
                    <td key={g} className="hidden px-2 py-2.5 text-right text-neutral-600 tabular-nums md:table-cell dark:text-neutral-400">
                      {r.byGame[g] || '–'}
                    </td>
                  ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!compact && (
        <details className="mt-3 text-xs text-neutral-600 dark:text-neutral-400">
          <summary className="cursor-pointer font-semibold">How scoring works</summary>
          <ul className="mt-2 list-disc space-y-0.5 pl-5">
            <li>Only daily puzzles score: three per game a day (Easy, Medium and Hard, each a different puzzle) in each mode, and your first attempt counts. Practice, archive and “Play more” rounds are just for fun.</li>
            <li>Word game: 70 pts for 1 guess, down to 20 for 6. Groups game & Match: 50 pts minus 10 per mistake.</li>
            <li>Strands: 50 pts minus 10 per hint (min 20). Mini: 60 pts minus 1 per 10 seconds (min 20; 10 if you used Check/Reveal). Clues: 50 pts on clue 1, down to 10 on clue 5.</li>
            <li>No time limit — play whenever you like and climb the table.</li>
            <li>👑 marks last week’s champion (most daily points, Monday to Sunday). 🥉🥈🥇💎🌟🔮🏆 are monthly ranks.</li>
          </ul>
        </details>
      )}
    </div>
  );
}

function GroupsTab({ me, code }: { me: Me | null; code?: string }) {
  const { go, mode } = useApp();
  const toast = useToast();
  const [activeCode, setActiveCode] = useState<string | null>(code ?? getActiveGroupCode());
  const [group, setGroup] = useState<GroupView | null>(null);
  const [joinCode, setJoinCode] = useState(code ?? '');
  const [newName, setNewName] = useState('');
  const { busy, error, setError, run } = useBusy();
  const myId = me?.user.id;
  const isMember = !!(group && myId && group.members[myId]);

  const load = useCallback(
    async (c: string) => {
      try {
        setGroup(await fetchGroup(c));
        setError(null);
      } catch (e) {
        setGroup(null);
        setError((e as Error).message);
      }
    },
    [setError],
  );

  useEffect(() => {
    if (!activeCode) return;
    load(activeCode);
    const t = window.setInterval(() => load(activeCode), 30000);
    return () => window.clearInterval(t);
  }, [activeCode, load]);

  const open = (g: GroupView | undefined) => {
    if (!g) return;
    setGroup(g);
    setActiveCode(g.code);
    history.replaceState(null, '', `#/groups/${g.code}`);
  };

  const shareLink = group ? `${location.origin}${location.pathname}#/groups/${group.code}` : '';

  return (
    <div className="grid gap-8 lg:grid-cols-[320px_1fr]">
      <aside className="space-y-5">
        <section className={card}>
          <h2 className="mb-3 flex items-center gap-2 font-bold">
            <UserPlus size={18} /> Join with a code
          </h2>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              run(() => joinGroup(joinCode), (g) => `Joined ${g.name}!`).then(open);
            }}
          >
            <input
              className={`${input} text-center font-mono text-lg tracking-[0.3em] uppercase`}
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
              placeholder="CODE"
              aria-label="Group code"
            />
            <button className={primary} disabled={busy || joinCode.length !== 6}>
              Join
            </button>
          </form>
        </section>

        <section className={card}>
          <h2 className="mb-3 flex items-center gap-2 font-bold">
            <Plus size={18} /> Host a group
          </h2>
          <form
            className="space-y-2"
            onSubmit={(e) => {
              e.preventDefault();
              run(() => createGroup(newName.trim()), (g) => `Created ${g.name} — share code ${g.code}`).then(open);
              setNewName('');
            }}
          >
            <input className={input} value={newName} onChange={(e) => setNewName(e.target.value)} placeholder={mode === 'general' ? 'Group name, e.g. Trivia Team' : 'Group name, e.g. Patent Team'} maxLength={24} />
            <button className={`${primary} w-full`} disabled={busy || !newName.trim()}>
              Create & get a code
            </button>
          </form>
        </section>

        {me && me.groups.length > 0 && (
          <section>
            <h2 className="mb-2 text-xs font-bold tracking-widest text-neutral-500 uppercase">Your groups</h2>
            <ul className="space-y-1.5">
              {me.groups.map((g) => (
                <li key={g.code}>
                  <button
                    onClick={() => {
                      setActiveCode(g.code);
                      setActiveGroupCode(g.code);
                      history.replaceState(null, '', `#/groups/${g.code}`);
                    }}
                    className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left ${
                      activeCode === g.code ? 'border-ink bg-white dark:border-neutral-300 dark:bg-neutral-800' : 'border-rule dark:border-rule-dark'
                    }`}
                  >
                    <span className="font-semibold">{g.name}</span>
                    <span className="font-mono text-xs text-neutral-500">{g.code}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </aside>

      <section>
        <ErrorBox error={error} />
        {group ? (
          <div className="animate-fade-in">
            <div className="mb-6 flex flex-wrap items-start justify-between gap-4 rounded-xl bg-gradient-to-br from-[#b4a7d6] to-[#f9df6d] p-5 text-ink">
              <div>
                <div className="text-xs font-bold tracking-widest uppercase opacity-70">Group</div>
                <h2 className="font-serif text-3xl font-black">{group.name}</h2>
                <p className="mt-1 text-sm opacity-80">
                  {Object.keys(group.members).length} member{Object.keys(group.members).length === 1 ? '' : 's'} · hosted by {group.members[group.hostId]?.name ?? 'someone'} · no time limit
                </p>
              </div>
              <div className="text-right">
                <div className="text-xs font-bold tracking-widest uppercase opacity-70">Join code</div>
                <div className="font-mono text-3xl font-black tracking-[0.25em]">{group.code}</div>
                <div className="mt-1 flex justify-end gap-3 text-xs font-semibold">
                  <button
                    className="flex items-center gap-1 underline"
                    onClick={async () => toast((await copyText(`Join my puzzle group “${group.name}” with code ${group.code}: ${shareLink}`)) ? 'Invite copied!' : 'Could not copy')}
                  >
                    <Copy size={12} /> Copy invite
                  </button>
                  <button className="flex items-center gap-1 underline" onClick={() => load(group.code)}>
                    <RefreshCw size={12} /> Refresh
                  </button>
                </div>
              </div>
            </div>

            {!isMember ? (
              <div className="mb-6 rounded-xl border-2 border-dashed border-ink p-5 text-center dark:border-neutral-400">
                <p className="mb-3">You’re viewing this group. Join to put your scores on the leaderboard.</p>
                <button className={`${primary} mx-auto`} disabled={busy} onClick={() => run(() => joinGroup(group.code), `Joined ${group.name}!`).then(open)}>
                  Join {group.name}
                </button>
              </div>
            ) : (
              <div className="mb-6 rounded-lg bg-[#f0eefa] p-4 text-sm dark:bg-[#2b2740]">
                🎯 Every daily puzzle you finish adds to this leaderboard automatically.{' '}
                <button className="font-semibold underline" onClick={() => go('#/')}>
                  Go play
                </button>
              </div>
            )}

            <Leaderboard group={group} myId={myId} />

            {isMember && myId && <GroupChat code={group.code} myId={myId} isHost={group.hostId === myId} />}

            {isMember && (
              <button
                className="mt-8 flex items-center gap-1.5 text-sm text-red-600 hover:underline"
                onClick={() => {
                  if (confirm(`Leave ${group.name}? Your scores will no longer appear on its leaderboard.`))
                    run(() => leaveGroup(group.code), `Left ${group.name}`).then(() => {
                      setGroup(null);
                      setActiveCode(null);
                      history.replaceState(null, '', '#/groups');
                    });
                }}
              >
                <LogOut size={14} /> Leave group
              </button>
            )}
          </div>
        ) : (
          !error && (
            <div className="rounded-xl border-2 border-dashed border-rule p-10 text-center dark:border-rule-dark">
              <Users size={48} strokeWidth={1.4} className="mx-auto" />
              <h2 className="mt-3 font-serif text-2xl font-black">Compete with friends & colleagues</h2>
              <p className="mx-auto mt-2 max-w-md text-sm text-neutral-600 dark:text-neutral-400">
                Host a group to get a 6-character code. Everyone who joins shares one leaderboard across every game and both modes — with no time limit.
              </p>
            </div>
          )
        )}
      </section>
    </div>
  );
}

/** Group chat: members only, last 100 messages, refreshed every few seconds while open. */
function GroupChat({ code, myId, isHost }: { code: string; myId: string; isHost: boolean }) {
  const [messages, setMessages] = useState<ChatMessage[] | null>(null);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const atBottom = useRef(true);

  useEffect(() => {
    let alive = true;
    const load = () =>
      fetchChat(code)
        .then((r) => alive && setMessages(r.messages))
        .catch((e) => alive && setError((e as Error).message));
    load();
    const t = window.setInterval(() => document.visibilityState === 'visible' && load(), 5000);
    return () => {
      alive = false;
      window.clearInterval(t);
    };
  }, [code]);

  // keep the newest message in view unless the reader has scrolled up
  useEffect(() => {
    const el = listRef.current;
    if (el && atBottom.current) el.scrollTop = el.scrollHeight;
  }, [messages]);

  const send = async () => {
    const t = text.trim();
    if (!t) return;
    setBusy(true);
    setError('');
    try {
      const r = await sendChat(code, t);
      setMessages(r.messages);
      setText('');
      atBottom.current = true;
      writeJSON('chatted', true);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const remove = async (id: string) => {
    try {
      setMessages((await deleteChat(code, id)).messages);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  let lastDay = '';
  return (
    <section className="mt-8">
      <h3 className="mb-3 flex items-center gap-2 font-serif text-2xl font-black">
        <MessageCircle size={22} /> Group chat
      </h3>
      <div className="rounded-xl border border-rule bg-white dark:border-rule-dark dark:bg-night-2">
        <div
          ref={listRef}
          onScroll={(e) => {
            const el = e.currentTarget;
            atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
          }}
          className="h-72 space-y-2 overflow-y-auto p-3"
          aria-label="Messages"
          aria-live="polite"
        >
          {!messages && !error && <p className="py-10 text-center text-sm text-neutral-500">Loading chat…</p>}
          {messages?.length === 0 && <p className="py-10 text-center text-sm text-neutral-500">No messages yet. Say g’day! 👋</p>}
          {messages?.map((m) => {
            const mine = m.userId === myId;
            const day = new Date(m.at).toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short' });
            const showDay = day !== lastDay;
            lastDay = day;
            return (
              <div key={m.id}>
                {showDay && <div className="my-2 text-center text-[11px] font-semibold text-neutral-400">{day}</div>}
                <div className={`group flex items-end gap-1.5 ${mine ? 'justify-end' : ''}`}>
                  {(mine || isHost) && (
                    <button onClick={() => remove(m.id)} className={`${mine ? 'order-0' : 'order-2'} rounded-full p-1 text-neutral-400 opacity-60 hover:bg-neutral-100 hover:opacity-100 dark:hover:bg-neutral-800`} aria-label="Delete message">
                      <Trash2 size={13} />
                    </button>
                  )}
                  <div className={`max-w-[80%] rounded-2xl px-3 py-2 text-sm ${mine ? 'rounded-br-sm bg-ink text-white dark:bg-white dark:text-ink' : 'rounded-bl-sm bg-neutral-100 dark:bg-neutral-800'}`}>
                    {!mine && <div className="text-[11px] font-bold text-[#8a6fd1]">{m.name}</div>}
                    <p className="break-words whitespace-pre-wrap">{m.text}</p>
                    <div className={`mt-0.5 text-[10px] ${mine ? 'text-white/60 dark:text-ink/60' : 'text-neutral-400'}`}>{new Date(m.at).toLocaleTimeString('en-AU', { hour: 'numeric', minute: '2-digit' })}</div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        <form
          className="flex gap-2 border-t border-rule p-2 dark:border-rule-dark"
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          <input
            value={text}
            onChange={(e) => setText(e.target.value.slice(0, 300))}
            placeholder="Message the group…"
            aria-label="Message"
            className="min-w-0 flex-1 rounded-full border border-rule bg-white px-4 py-2 outline-none focus:ring-2 focus:ring-[#b4a7d6] dark:border-rule-dark dark:bg-night-2"
          />
          <button className="flex items-center gap-1 rounded-full bg-ink px-4 py-2 text-sm font-bold text-white disabled:opacity-40 dark:bg-white dark:text-ink" disabled={busy || !text.trim()} aria-label="Send message">
            <Send size={16} />
          </button>
        </form>
      </div>
      {error && <p className="mt-2 text-sm text-red-700 dark:text-red-300">{error}</p>}
      <p className="mt-1 text-xs text-neutral-500">Only group members can see this. Be kind! {isHost ? 'As host, you can delete any message.' : ''}</p>
    </section>
  );
}

// ---------------------------------------------------------------- friends & challenges
function ChallengeModal({ friend, onClose }: { friend: FriendSummary | null; onClose: () => void }) {
  const app = useApp();
  const [game, setGame] = useState<GameId>('wordle');
  const [mode, setMode] = useState<Mode>(app.mode);
  const [kind, setKind] = useState<'challenge' | 'race'>('challenge');
  const { busy, error, setError, run } = useBusy();
  useEffect(() => setError(null), [friend, setError]);
  return (
    <Modal open={!!friend} onClose={onClose} title={friend ? `Challenge ${friend.username}` : ''}>
      {friend && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Type of challenge">
            {(
              [
                ['challenge', '⚔️ Challenge', 'Play any time · most points wins'],
                ['race', '⏱️ Live race', 'Play at the same time · fastest wins'],
              ] as const
            ).map(([k, label, sub]) => (
              <button
                key={k}
                role="radio"
                aria-checked={kind === k}
                onClick={() => setKind(k)}
                className={`rounded-xl border-2 p-3 text-left ${kind === k ? 'border-ink bg-neutral-50 dark:border-white dark:bg-neutral-800' : 'border-rule dark:border-rule-dark'}`}
              >
                <div className="font-bold">{label}</div>
                <div className="text-xs text-neutral-500">{sub}</div>
              </button>
            ))}
          </div>
          <p className="text-sm text-neutral-600 dark:text-neutral-400">
            {kind === 'race'
              ? `You’ll both get the same brand-new puzzle and start together once you’re both ready. Fastest solve wins; each mistake adds 10 seconds. ${friend.username} needs to open the race too.`
              : 'You’ll both get the same puzzle — one neither of you has played. Highest points wins. No time limit.'}
          </p>
          <div className="grid grid-cols-2 rounded-full border border-rule p-1 text-sm font-semibold dark:border-rule-dark">
            {(['medtech', 'general'] as const).map((m) => (
              <button key={m} onClick={() => setMode(m)} className={`rounded-full py-2 ${mode === m ? 'bg-ink text-white dark:bg-white dark:text-ink' : ''}`}>
                {MODE_LABEL[m].emoji} {MODE_LABEL[m].short}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {GAME_ORDER.map((g) => (
              <button
                key={g}
                onClick={() => setGame(g)}
                className={`rounded-lg border-2 p-3 text-left text-sm font-bold ${game === g ? 'border-ink dark:border-white' : 'border-transparent'}`}
                style={{ background: app.dark ? GAMES[g].darkColor : GAMES[g].color, color: '#121213' }}
              >
                <GameIcon game={g} size={22} className="mb-1" />
                {GAMES[g].name[mode]}
              </button>
            ))}
          </div>
          <ErrorBox error={error} />
          {kind === 'race' ? (
            <button
              className={`${primary} w-full`}
              disabled={busy}
              onClick={() =>
                run(() => createRace(friend, game, mode), `Race invite sent to ${friend.username}!`).then((r) => {
                  if (!r) return;
                  onClose();
                  app.go(`#/race/${r.id}`);
                })
              }
            >
              <Timer size={18} /> Start a race
            </button>
          ) : (
            <button
              className={`${primary} w-full`}
              disabled={busy}
              onClick={() =>
                run(() => createChallenge(friend, game, mode), `Challenge sent to ${friend.username}!`).then((c) => {
                  if (!c) return;
                  onClose();
                  if (!c.results[c.from]) app.play(c.puzzleId);
                })
              }
            >
              <Swords size={18} /> Send challenge & play
            </button>
          )}
        </div>
      )}
    </Modal>
  );
}

/** Lists everyone with an account (hidden players excepted) with a one-tap Add button. */
function PlayerFinder({ me }: { me: Me }) {
  const [players, setPlayers] = useState<{ id: string; username: string }[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [q, setQ] = useState('');
  const [showAll, setShowAll] = useState(false);
  const { busy, error, run } = useBusy();
  useEffect(() => {
    fetchPlayers()
      .then(setPlayers)
      .catch((e) => setLoadError((e as Error).message));
  }, []);
  const friends = new Set(me.friends.map((f) => f.id));
  const outgoing = new Set(me.outgoing.map((f) => f.id));
  const incoming = new Set(me.incoming.map((f) => f.id));
  const query = q.trim().toLowerCase();
  const list = (players ?? []).filter((p) => p.id !== me.user.id && (!query || p.username.toLowerCase().includes(query)));
  const shown = showAll || query ? list : list.slice(0, 30);

  return (
    <section className={card}>
      <h2 className="mb-3 flex items-center gap-2 font-bold">
        <Search size={18} /> Find players {players && <span className="text-sm font-normal text-neutral-500">({list.length})</span>}
      </h2>
      <input className={`${input} !py-2`} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search usernames" aria-label="Search players" />
      <ErrorBox error={error || loadError} />
      {!players && !loadError && <p className="mt-3 text-sm text-neutral-500">Loading players…</p>}
      {players && list.length === 0 && <p className="mt-3 text-sm text-neutral-500">{query ? 'No one by that name.' : 'No other players yet. Share the site!'}</p>}
      <ul className="mt-3 max-h-80 space-y-1 overflow-y-auto pr-1">
        {shown.map((p) => (
          <li key={p.id} className="flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-neutral-50 dark:hover:bg-neutral-800">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#b4a7d6] text-xs font-black text-ink">{p.username[0].toUpperCase()}</span>
            <span className="min-w-0 flex-1 truncate font-semibold">{p.username}</span>
            {friends.has(p.id) ? (
              <span className="flex items-center gap-1 text-xs font-semibold text-[#6aaa64]">
                <Check size={14} /> Friends
              </span>
            ) : outgoing.has(p.id) ? (
              <span className="text-xs text-neutral-500">Requested</span>
            ) : incoming.has(p.id) ? (
              <button className={`${secondary} !px-3 !py-1`} disabled={busy} onClick={() => run(() => respondFriend(p.id, true), `You and ${p.username} are now friends!`)}>
                Accept
              </button>
            ) : (
              <button
                className={`${secondary} !px-3 !py-1`}
                disabled={busy}
                aria-label={`Add ${p.username}`}
                onClick={() => run(() => sendFriendRequest(p.username), (r) => (r.status === 'friends' ? `You and ${r.username} are now friends!` : `Request sent to ${r.username}`))}
              >
                <UserPlus size={14} /> Add
              </button>
            )}
          </li>
        ))}
      </ul>
      {!showAll && !query && list.length > shown.length && (
        <button className="mt-2 text-sm font-semibold underline" onClick={() => setShowAll(true)}>
          Show all {list.length}
        </button>
      )}
      <p className="mt-2 text-xs text-neutral-500">Players who hide themselves from leaderboards aren’t listed.</p>
    </section>
  );
}

function FriendsTab({ me }: { me: Me }) {
  const [username, setUsername] = useState('');
  const [challenging, setChallenging] = useState<FriendSummary | null>(null);
  const { busy, error, run } = useBusy();
  const myRank = rankFor(Object.values(me.results), todayNumber())?.id ?? null;
  const ranked = [...me.friends, { id: me.user.id, username: me.user.username, rank: myRank, points: Object.values(me.results).reduce((a, r) => a + (r.day !== undefined ? r.points : 0), 0), solved: Object.values(me.results).filter((r) => r.won).length, played: [] }].sort(
    // friends who hide their scores go last, unranked
    (a, b) => Number(!!('hidden' in a && a.hidden)) - Number(!!('hidden' in b && b.hidden)) || b.points - a.points,
  );

  return (
    <div className="grid gap-8 lg:grid-cols-[320px_1fr]">
      <aside className="space-y-5">
        <section className={card}>
          <h2 className="mb-3 flex items-center gap-2 font-bold">
            <UserPlus size={18} /> Add a friend
          </h2>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              run(() => sendFriendRequest(username.trim()), (r) => (r.status === 'friends' ? `You and ${r.username} are now friends!` : `Request sent to ${r.username}`)).then((r) => r && setUsername(''));
            }}
          >
            <input className={input} value={username} onChange={(e) => setUsername(e.target.value.replace(/[^A-Za-z0-9_]/g, ''))} placeholder="Their username" maxLength={20} />
            <button className={primary} disabled={busy || username.length < 3}>
              Add
            </button>
          </form>
          <ErrorBox error={error} />
          <p className="mt-2 text-xs text-neutral-500">
            Your username is <strong>{me.user.username}</strong> — share it so friends can add you.
          </p>
        </section>

        <PlayerFinder me={me} />

        {me.incoming.length > 0 && (
          <section className={card}>
            <h2 className="mb-2 font-bold">Friend requests</h2>
            <ul className="space-y-2">
              {me.incoming.map((r) => (
                <li key={r.id} className="flex items-center gap-2">
                  <span className="flex-1 font-semibold">{r.username}</span>
                  <button className={secondary} disabled={busy} onClick={() => run(() => respondFriend(r.id, true), `You and ${r.username} are now friends!`)} aria-label={`Accept ${r.username}`}>
                    <Check size={16} /> Accept
                  </button>
                  <button className="rounded-full p-2 hover:bg-neutral-200 dark:hover:bg-neutral-800" disabled={busy} onClick={() => run(() => respondFriend(r.id, false))} aria-label={`Decline ${r.username}`}>
                    <X size={16} />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        {me.outgoing.length > 0 && (
          <section>
            <h2 className="mb-2 text-xs font-bold tracking-widest text-neutral-500 uppercase">Sent requests</h2>
            <ul className="space-y-1 text-sm">
              {me.outgoing.map((r) => (
                <li key={r.id} className="flex items-center justify-between">
                  {r.username} <span className="text-xs text-neutral-500">pending</span>
                  <button className="text-xs underline" onClick={() => run(() => removeFriend(r.id))}>
                    cancel
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </aside>

      <section>
        <h2 className="mb-3 flex items-center gap-2 font-serif text-2xl font-black">
          <Users size={22} /> Friends
        </h2>
        {me.friends.length === 0 ? (
          <div className="rounded-xl border-2 border-dashed border-rule p-10 text-center dark:border-rule-dark">
            <UserPlus size={44} strokeWidth={1.4} className="mx-auto" />
            <p className="mx-auto mt-3 max-w-sm text-sm text-neutral-600 dark:text-neutral-400">Add friends by username to compare points and send them head-to-head challenges.</p>
          </div>
        ) : (
          <ul className="space-y-2">
            {ranked.map((f, i) => (
              <li key={f.id} className={`flex flex-wrap items-center gap-3 rounded-xl border p-4 ${f.id === me.user.id ? 'border-[#c9b458] bg-[#fff7d6] dark:bg-[#3b3520]' : 'border-rule bg-white dark:border-rule-dark dark:bg-night-2'}`}>
                <span className="w-7 text-lg font-bold">{'hidden' in f && f.hidden ? '–' : (MEDALS[i] ?? i + 1)}</span>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-bold">
                    {f.username}
                    <RankBadge rank={f.rank} short /> {f.id === me.user.id && <span className="text-xs font-normal text-neutral-500">(you)</span>}
                  </div>
                  <div className="text-xs text-neutral-500">{'hidden' in f && f.hidden ? 'Scores hidden' : `${f.points} pts · ${f.solved} solved`}</div>
                </div>
                {f.id !== me.user.id && (
                  <>
                    <button className={`${primary} !px-4 !py-2 text-sm`} onClick={() => setChallenging(f as FriendSummary)} aria-label={`Challenge ${f.username}`}>
                      <Swords size={16} /> <span className="hidden sm:inline">Challenge</span>
                    </button>
                    <button
                      className="rounded-full p-2 text-neutral-500 hover:bg-neutral-200 dark:hover:bg-neutral-800"
                      aria-label={`Remove ${f.username}`}
                      title="Remove friend"
                      onClick={() => confirm(`Remove ${f.username} from your friends?`) && run(() => removeFriend(f.id), `Removed ${f.username}`)}
                    >
                      <UserMinus size={16} />
                    </button>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
      <ChallengeModal friend={challenging} onClose={() => setChallenging(null)} />
    </div>
  );
}

export function ChallengeCard({ c, me, compact }: { c: ChallengeView; me: Me; compact?: boolean }) {
  const { play } = useApp();
  const { busy, run } = useBusy();
  const s = challengeState(c, me.user.id);
  const tone = {
    turn: 'bg-[#fde7d9] dark:bg-[#4a2e1f]',
    waiting: 'bg-white dark:bg-night-2',
    win: 'bg-[#dff3d6] dark:bg-[#24391f]',
    loss: 'bg-white dark:bg-night-2',
    tie: 'bg-white dark:bg-night-2',
    muted: 'bg-white opacity-60 dark:bg-night-2',
  }[s.tone];
  const mode = c.mode as Mode;
  const game = c.game as GameId;
  return (
    <li className={`flex flex-wrap items-center gap-3 rounded-xl border border-rule p-4 dark:border-rule-dark ${tone}`}>
      <span className="h-10 w-10 shrink-0 rounded-lg" style={{ background: GAMES[game].color }} aria-hidden />
      <div className="min-w-0 flex-1">
        <div className="font-bold">
          {c.from === me.user.id ? `You challenged ${c.toName}` : `${c.fromName} challenged you`}
        </div>
        <div className="text-xs text-neutral-600 dark:text-neutral-400">
          {GAMES[game].name[mode] ?? game} · {MODE_LABEL[mode]?.emoji} {MODE_LABEL[mode]?.short}
          {s.mine && ` · you ${s.mine.points}`}
          {s.theirs && (s.mine || c.status !== 'open') ? ` · ${s.otherName} ${s.theirs.points}` : s.theirs ? ` · ${s.otherName} has played` : ''}
        </div>
      </div>
      <span className="text-sm font-bold">{s.label}</span>
      {s.yourTurn && (
        <>
          <button className={`${primary} !px-4 !py-2 text-sm`} onClick={() => play(c.puzzleId)}>
            Play
          </button>
          {!compact && c.to === me.user.id && (
            <button className="text-xs underline" disabled={busy} onClick={() => run(() => declineChallenge(c.id))}>
              decline
            </button>
          )}
        </>
      )}
    </li>
  );
}

/** Live races: invites to join, races in progress, and recent results. */
function RaceList({ races, me }: { races: RaceView[]; me: Me }) {
  const { go } = useApp();
  const myId = me.user.id;
  const wins = races.filter((r) => raceOutcome(r, myId) === 'win').length;
  return (
    <section className="mb-8">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-serif text-2xl font-black">
          <Timer size={22} /> Races
        </h2>
        <span className="text-sm text-neutral-600 dark:text-neutral-400">
          Won <strong>{wins}</strong> of {races.filter((r) => r.status === 'done').length}
        </span>
      </div>
      <ul className="space-y-2">
        {races.map((r) => {
          const other = r.from === myId ? r.toName : r.fromName;
          const outcome = raceOutcome(r, myId);
          const invite = r.status === 'waiting' && !r.ready[myId];
          const label =
            outcome === 'win' ? 'You won 🏆' : outcome === 'loss' ? `${other} won` : outcome === 'tie' ? 'Tie' : r.status === 'live' ? (r.results[myId] ? `Waiting for ${other}` : 'Racing now!') : invite ? (r.to === myId ? `${other} wants to race!` : 'Get ready') : `Waiting for ${other}`;
          return (
            <li key={r.id} className={`flex items-center gap-3 rounded-xl border p-3 ${invite || (r.status === 'live' && !r.results[myId]) ? 'border-[#c9b458] bg-[#fff7d6] dark:bg-[#3b3520]' : 'border-rule bg-white dark:border-rule-dark dark:bg-night-2'}`}>
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-ink" style={{ background: GAMES[r.game].color }}>
                <GameIcon game={r.game} size={20} />
              </span>
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-bold">
                  {GAMES[r.game].name[r.mode]} vs {other}
                </div>
                <div className="text-xs text-neutral-500">{label}</div>
              </div>
              {r.status !== 'done' ? (
                <button className={`${primary} !px-4 !py-2 text-sm`} onClick={() => go(`#/race/${r.id}`)}>
                  {invite ? 'Join' : 'Open'}
                </button>
              ) : (
                <button className={`${secondary} !px-3 !py-1.5`} onClick={() => go(`#/race/${r.id}`)}>
                  View
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function ChallengesTab({ me }: { me: Me }) {
  const { go } = useApp();
  const open = me.challenges.filter((c) => c.status === 'open');
  const done = me.challenges.filter((c) => c.status !== 'open');
  const record = done.reduce(
    (acc, c) => {
      const s = challengeState(c, me.user.id);
      if (s.tone === 'win' || s.tone === 'loss' || s.tone === 'tie') acc[s.tone]++;
      return acc;
    },
    { win: 0, loss: 0, tie: 0 },
  );
  const races = (me.races ?? []).filter((r) => r.status !== 'cancelled');
  return (
    <div className="mx-auto max-w-3xl">
      {races.length > 0 && <RaceList races={races} me={me} />}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 font-serif text-2xl font-black">
          <Swords size={22} /> Challenges
        </h2>
        <span className="text-sm text-neutral-600 dark:text-neutral-400">
          Record: <strong>{record.win}</strong>W · <strong>{record.loss}</strong>L · <strong>{record.tie}</strong>T
        </span>
      </div>
      {me.challenges.length === 0 ? (
        <div className="rounded-xl border-2 border-dashed border-rule p-10 text-center dark:border-rule-dark">
          <Swords size={44} strokeWidth={1.4} className="mx-auto" />
          <p className="mx-auto mt-3 max-w-sm text-sm text-neutral-600 dark:text-neutral-400">Challenge a friend to the same puzzle — highest points wins.</p>
          <button className={`${primary} mx-auto mt-4`} onClick={() => go('#/friends')}>
            Pick a friend
          </button>
        </div>
      ) : (
        <>
          {open.length > 0 && (
            <ul className="mb-8 space-y-2">
              {open.map((c) => (
                <ChallengeCard key={c.id} c={c} me={me} />
              ))}
            </ul>
          )}
          {done.length > 0 && (
            <>
              <h3 className="mb-2 text-xs font-bold tracking-widest text-neutral-500 uppercase">Finished</h3>
              <ul className="space-y-2">
                {done.map((c) => (
                  <ChallengeCard key={c.id} c={c} me={me} />
                ))}
              </ul>
            </>
          )}
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- profile
function achievements(me: Me) {
  const all = (['medtech', 'general'] as Mode[]).flatMap((mode) => GAME_ORDER.map((game) => ({ mode, game, stats: getStats(mode, game) })));
  const results = (game?: GameId) => all.filter((s) => !game || s.game === game).flatMap((s) => Object.values(s.stats.results));
  const won = (game: GameId, test: (score: number, helped?: boolean) => boolean) => results(game).some((r) => r.won && test(r.score, r.helped));
  const total = results().length;
  const challengeWins = me.challenges.filter((c) => challengeState(c, me.user.id).tone === 'win').length;
  const streak = dailyStreak(me);
  const myId = me.user.id;
  const raceWins = (me.races ?? []).filter((r) => raceOutcome(r, myId) === 'win');
  // friends beaten in a challenge or a race
  const beaten = new Set([
    ...me.challenges.filter((c) => challengeState(c, myId).tone === 'win').map((c) => (c.from === myId ? c.to : c.from)),
    ...raceWins.map((r) => (r.from === myId ? r.to : r.from)),
  ]);
  // remember the best rank reached (ranks drop each month)
  const tierNow = rankFor(Object.values(me.results), todayNumber())?.tier ?? -1;
  const bestTier = Math.max(tierNow, readJSON<number>('bestTier', -1));
  if (bestTier > readJSON<number>('bestTier', -1)) writeJSON('bestTier', bestTier);
  return [
    { icon: '📄', name: 'First Filing', desc: 'Finish any puzzle', got: total > 0 },
    { icon: '🎯', name: 'Two-Guess Wonder', desc: 'Solve the word game in 2 guesses or fewer', got: won('wordle', (s) => s <= 2) },
    { icon: '🧩', name: 'Flawless Connections', desc: 'Solve the groups game with no mistakes', got: won('connections', (s) => s === 0) },
    { icon: '🧵', name: 'Spangram Sprint', desc: 'Solve the Strands-style game without hints', got: won('strands', (s) => s === 0) },
    { icon: '⚡', name: 'Speed Filer', desc: 'Finish a Mini in under a minute, unaided', got: won('mini', (s, h) => !h && s <= 60) },
    { icon: '💡', name: 'Eureka Moment', desc: 'Name the invention on the first clue', got: won('clues', (s) => s === 1) },
    { icon: '🤝', name: 'Perfect Match', desc: 'Match every inventor with no mistakes', got: won('inventors', (s) => s === 0) },
    { icon: '🎓', name: 'Renaissance Mind', desc: 'Win every one of the seven games', got: GAME_ORDER.every((g) => results(g).some((r) => r.won)) },
    { icon: '🔀', name: 'Bilingual', desc: 'Play in both modes', got: (['medtech', 'general'] as Mode[]).every((m) => all.some((s) => s.mode === m && s.stats.played > 0)) },
    { icon: '♾️', name: 'Bottomless', desc: 'Play 10 unlimited rounds', got: (['medtech', 'general'] as Mode[]).reduce((n, m) => n + GAME_ORDER.reduce((k, g) => k + getStats(m, g, true).played, 0), 0) >= 10 },
    { icon: '⚖️', name: 'Watertight', desc: 'Rebuild a claim on the first check', got: won('claims', (s) => s === 1) },
    { icon: '🔥', name: 'Streak of Three', desc: 'Win a daily 3 days running', got: all.some((s) => s.stats.maxStreak >= 3) },
    { icon: '📚', name: 'Archivist', desc: 'Finish 25 puzzles', got: total >= 25 },
    { icon: '👥', name: 'Team Player', desc: 'Join a group', got: me.groups.length > 0 },
    { icon: '🦋', name: 'Social Butterfly', desc: 'Make 3 friends', got: me.friends.length >= 3 },
    { icon: '⚔️', name: 'Duellist', desc: 'Win a challenge', got: challengeWins > 0 },
    { icon: '🕯️', name: 'On a Roll', desc: 'Play a daily 3 days in a row', got: streak.best >= 3 },
    { icon: '📅', name: 'Week Warrior', desc: 'Keep a 7-day daily streak', got: streak.best >= 7 },
    { icon: '🗓️', name: 'Monthly Machine', desc: 'Keep a 30-day daily streak', got: streak.best >= 30 },
    { icon: '💯', name: 'Centurion', desc: 'Keep a 100-day daily streak', got: streak.best >= 100 },
    { icon: '🧊', name: 'Saved by the Ice', desc: 'Have a streak freeze save your streak', got: streak.usedFreeze },
    { icon: '✅', name: 'Perfect Week', desc: 'Play a daily every day from Monday to Sunday', got: streak.perfectWeek },
    { icon: '🧠', name: 'No Help Needed', desc: 'Solve a Mini without Check or Reveal', got: won('mini', (_s, h) => !h) },
    { icon: '🏹', name: 'Giant Slayer', desc: 'Beat 5 different friends in challenges or races', got: beaten.size >= 5 },
    { icon: '🏁', name: 'Off the Line', desc: 'Win a live race', got: raceWins.length > 0 },
    { icon: '🏎️', name: 'Speed Demon', desc: 'Win 5 live races', got: raceWins.length >= 5 },
    { icon: '🥇', name: 'Going for Gold', desc: 'Reach Gold rank', got: bestTier >= 2 },
    { icon: '💎', name: 'Diamond Standard', desc: 'Reach Diamond rank', got: bestTier >= 3 },
    { icon: '🌟', name: 'Mastermind', desc: 'Reach Master rank', got: bestTier >= 4 },
    { icon: '🏆', name: 'Living Legend', desc: 'Reach Legend rank', got: bestTier >= 6 },
    { icon: '👑', name: 'Crowned', desc: 'Be a group’s champion of the week', got: readJSON<boolean>('wasChampion', false) },
    { icon: '💬', name: 'Chatterbox', desc: 'Send a message in a group chat', got: readJSON<boolean>('chatted', false) },
  ];
}

/** This month's rank, progress to the next one, and what happens at the end of the month. */
function RankCard({ me }: { me: Me }) {
  const today = todayNumber();
  const r = rankFor(Object.values(me.results), today);
  const daysLeft = r ? r.monthEnd - today + 1 : 0;
  const prev = r ? TIERS[r.tier] : TIERS[0];
  const next = r?.nextAt != null ? TIERS[r.tier + 1] : null;
  const pct = r && next ? Math.min(100, Math.round(((r.monthPoints - prev.min) / (next.min - prev.min)) * 100)) : 100;
  return (
    <section className={card}>
      <div className="flex flex-wrap items-center gap-4">
        <span className="text-5xl" aria-hidden>
          {r ? r.emoji : '🎖️'}
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-xs font-bold tracking-widest text-neutral-500 uppercase">Monthly rank</div>
          <h3 className="font-serif text-2xl font-black">{r ? r.name : 'Unranked'}</h3>
          <p className="text-sm text-neutral-600 dark:text-neutral-400">
            {!r
              ? 'Score points on any daily puzzle to get a rank.'
              : next
                ? `${r.monthPoints} daily points this month · ${Math.max(0, next.min - r.monthPoints)} more for ${next.emoji} ${next.name}`
                : `${r.monthPoints} daily points this month · top rank!`}
          </p>
        </div>
      </div>
      {r && (
        <>
          <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-700" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Progress to next rank">
            <div className="h-full rounded-full bg-gradient-to-r from-[#c9b458] to-[#6aaa64]" style={{ width: `${pct}%` }} />
          </div>
          <p className="mt-2 text-xs text-neutral-500">
            {r.tier > 0
              ? `New month in ${daysLeft} day${daysLeft === 1 ? '' : 's'}: you’ll drop to ${TIERS[r.tier - 1].emoji} ${TIERS[r.tier - 1].name}, then climb again with next month’s points.`
              : `New month in ${daysLeft} day${daysLeft === 1 ? '' : 's'}. Bronze is the lowest rank, so you can’t drop.`}{' '}
            Ranks: {TIERS.map((t) => `${t.emoji} ${t.min}+`).join(' · ')}
          </p>
        </>
      )}
    </section>
  );
}

function ProfileTab({ me }: { me: Me }) {
  const { mode } = useApp();
  const [pwOpen, setPwOpen] = useState(false);
  const [oldPw, setOldPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const { busy, error, run } = useBusy();
  const results = Object.values(me.results);
  const points = results.reduce((a, r) => a + (r.day !== undefined ? r.points : 0), 0); // daily puzzles only
  const list = achievements(me);
  const earned = list.filter((a) => a.got).length;

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <section className={`${card} flex flex-wrap items-center gap-5`}>
        <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#b4a7d6] font-serif text-3xl font-black text-ink">{me.user.username[0].toUpperCase()}</div>
        <div className="flex-1">
          <h2 className="font-serif text-3xl font-black">{me.user.username}</h2>
          <p className="text-sm text-neutral-500">Playing since {new Date(me.user.createdAt).toLocaleDateString('en-AU', { month: 'long', year: 'numeric' })}</p>
        </div>
        <div className="grid grid-cols-4 gap-4 text-center">
          {[
            [points, 'Points'],
            [results.filter((r) => r.won).length, 'Solved'],
            [me.friends.length, 'Friends'],
            [me.groups.length, 'Groups'],
          ].map(([v, l]) => (
            <div key={l}>
              <div className="text-2xl font-bold tabular-nums">{v}</div>
              <div className="text-[11px] text-neutral-500 uppercase">{l}</div>
            </div>
          ))}
        </div>
      </section>

      <RankCard me={me} />

      <section>
        <h3 className="mb-3 font-serif text-2xl font-black">By game</h3>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {GAME_ORDER.map((g) => {
            const rs = results.filter((r) => r.game === g);
            return (
              <div key={g} className="flex items-center gap-3 rounded-lg border border-rule p-3 dark:border-rule-dark">
                <span className="h-8 w-8 shrink-0 rounded" style={{ background: GAMES[g].color }} />
                <div className="flex-1 text-sm">
                  <div className="font-bold">{GAMES[g].name[mode]}</div>
                  <div className="text-xs text-neutral-500">
                    {rs.filter((r) => r.won).length}/{rs.length} won · {rs.reduce((a, r) => a + (r.day !== undefined ? r.points : 0), 0)} daily pts
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section>
        <h3 className="mb-3 flex items-center gap-2 font-serif text-2xl font-black">
          <Award size={22} /> Achievements <span className="text-base font-normal text-neutral-500">{earned}/{list.length}</span>
        </h3>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((a) => (
            <div key={a.name} className={`flex items-center gap-3 rounded-lg border p-3 ${a.got ? 'border-[#c9b458] bg-[#fff7d6] dark:bg-[#3b3520]' : 'border-rule opacity-50 grayscale dark:border-rule-dark'}`}>
              <span className="text-2xl">{a.icon}</span>
              <div className="text-sm">
                <div className="font-bold">{a.name}</div>
                <div className="text-xs text-neutral-600 dark:text-neutral-400">{a.desc}</div>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className={`${card} flex flex-wrap items-center gap-4`}>
        {me.user.hidden ? <EyeOff size={22} className="shrink-0" /> : <Eye size={22} className="shrink-0" />}
        <div className="min-w-0 flex-1">
          <h3 className="font-bold">Show me on leaderboards</h3>
          <p className="text-sm text-neutral-600 dark:text-neutral-400">
            {me.user.hidden
              ? 'You’re hidden. Your scores are kept off the public daily board, your groups’ leaderboards and your friends’ lists. You can still see your own scores everywhere.'
              : 'Everyone can see your name and daily points on the public board, in your groups and on your friends’ lists. Turn this off to hide your scores.'}
          </p>
        </div>
        <button
          role="switch"
          aria-checked={!me.user.hidden}
          aria-label="Show me on leaderboards"
          disabled={busy}
          onClick={() => run(() => setLeaderboardHidden(!me.user.hidden), me.user.hidden ? 'You’re back on the leaderboards' : 'Hidden from leaderboards')}
          className={`relative h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-50 ${me.user.hidden ? 'bg-neutral-300 dark:bg-neutral-600' : 'bg-[#6aaa64]'}`}
        >
          <span className={`absolute top-0.5 left-0.5 h-6 w-6 rounded-full bg-white shadow transition-transform ${me.user.hidden ? '' : 'translate-x-5'}`} />
        </button>
      </section>

      <section className="flex flex-wrap gap-3 border-t border-rule pt-6 dark:border-rule-dark">
        <FeedbackButton className={secondary} />
        <a href="#/admin" className={secondary}>
          <LockKeyhole size={16} /> Admin
        </a>
        <button className={secondary} onClick={() => setPwOpen(true)}>
          <KeyRound size={16} /> Change password
        </button>
        <button className={secondary} onClick={() => run(() => logOut(), 'Signed out')}>
          <LogOut size={16} /> Log out
        </button>
      </section>

      <Modal open={pwOpen} onClose={() => setPwOpen(false)} title="Change password">
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => changePassword(oldPw, newPw), 'Password changed').then((r) => {
              if (r) {
                setPwOpen(false);
                setOldPw('');
                setNewPw('');
              }
            });
          }}
        >
          <input className={input} type="password" value={oldPw} onChange={(e) => setOldPw(e.target.value)} placeholder="Current password" autoComplete="current-password" />
          <input className={input} type="password" value={newPw} onChange={(e) => setNewPw(e.target.value)} placeholder="New password (6+ characters)" autoComplete="new-password" />
          <ErrorBox error={error} />
          <button className={`${primary} w-full`} disabled={busy || newPw.length < 6 || !oldPw}>
            Save
          </button>
        </form>
      </Modal>
    </div>
  );
}

// ---------------------------------------------------------------- page
export function Clubhouse({ tab, code }: { tab: ClubTab; code?: string }) {
  const { goHub, go, dark, toggleDark } = useApp();
  const { auth, me } = useSocial();
  const [loading, setLoading] = useState(!!auth && !me);
  const toast = useToast();

  useEffect(() => {
    if (!auth) return;
    refreshMe()
      .catch((e) => toast((e as Error).message))
      .finally(() => setLoading(false));
  }, [auth, toast]);

  // after signing up or logging in here, head back to the homepage
  // (except on a group invite link, so the player can join the group they were invited to)
  const [signedOutOnOpen] = useState(!auth);
  useEffect(() => {
    if (auth && (tab === 'login' || (signedOutOnOpen && !code))) go('#/');
  }, [tab, auth, code, signedOutOnOpen, go]);

  const badge = notificationCount();
  const incoming = me?.incoming.length ?? 0;
  const turns = badge - incoming;
  const tabs: { id: ClubTab; label: string; icon: typeof Users; count?: number }[] = [
    { id: 'daily', label: 'Today', icon: Globe2 },
    { id: 'groups', label: 'Groups', icon: Users },
    { id: 'friends', label: 'Friends', icon: UserPlus, count: incoming },
    { id: 'challenges', label: 'Challenges', icon: Swords, count: turns },
    { id: 'profile', label: auth ? auth.user.username : 'Sign in', icon: UserCircle2 },
  ];

  let body: ReactNode;
  if (tab === 'admin') body = <AdminPanel />;
  else if (tab === 'daily') body = <DailyLeaderboard />;
  else if (!auth) {
    body = (
      <AuthForm
        reason={
          tab === 'groups' && code ? (
            <>
              Sign up or log in to join group <strong className="font-mono">{code}</strong> and get on its leaderboard.
            </>
          ) : tab === 'groups' ? (
            'Sign up to host or join a group and compete on a shared leaderboard.'
          ) : undefined
        }
      />
    );
  } else if (!me) {
    body = <p className="py-20 text-center text-neutral-500">{loading ? 'Loading…' : 'Couldn’t load your account — check your connection.'}</p>;
  } else if (tab === 'friends') body = <FriendsTab me={me} />;
  else if (tab === 'challenges') body = <ChallengesTab me={me} />;
  else if (tab === 'profile' || tab === 'login') body = <ProfileTab me={me} />;
  else body = <GroupsTab me={me} code={code} />;

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-30 border-b border-rule bg-paper/95 backdrop-blur dark:border-rule-dark dark:bg-night/95">
        <div className="mx-auto flex h-14 max-w-5xl items-center gap-2 px-2 sm:px-4">
          <button onClick={goHub} className="rounded-full p-2 hover:bg-neutral-200 dark:hover:bg-neutral-800" aria-label="Back to puzzle hub">
            <ArrowLeft size={22} />
          </button>
          <h1 className="flex-1 font-serif text-2xl font-black">Clubhouse</h1>
          <button onClick={toggleDark} className="rounded-full p-2 hover:bg-neutral-200 dark:hover:bg-neutral-800" aria-label="Toggle dark mode">
            {dark ? <Sun size={20} /> : <Moon size={20} />}
          </button>
        </div>
        <nav className="mx-auto grid max-w-5xl grid-cols-5 px-1 sm:flex sm:gap-1 sm:px-4" aria-label="Clubhouse sections">
          {tabs.map((t) => {
            const active = tab === t.id || (t.id === 'profile' && tab === 'login');
            return (
              <button
                key={t.id}
                onClick={() => go(`#/${t.id}`)}
                className={`relative flex min-w-0 flex-col items-center gap-0.5 border-b-[3px] px-1 py-2 text-[11px] font-bold sm:shrink-0 sm:flex-row sm:gap-1.5 sm:px-3 sm:py-2.5 sm:text-sm ${active ? 'border-ink dark:border-white' : 'border-transparent text-neutral-500'}`}
              >
                <t.icon size={16} /> <span className="max-w-full truncate">{t.label}</span>
                {!!t.count && <span className="absolute top-0.5 right-1 rounded-full bg-[#e5533d] px-1.5 text-[11px] leading-5 text-white sm:static">{t.count}</span>}
              </button>
            );
          })}
        </nav>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-6">{body}</main>
    </div>
  );
}
