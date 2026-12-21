import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Delete, EyeOff, Lock, LockKeyhole, RefreshCw, Search, Sparkles } from 'lucide-react';
import { FeedbackList } from './Feedback';

const SESSION_KEY = 'dailyfiling:adminsess';
const PIN_LENGTH = 6;

interface AdminPlayer {
  id: string;
  username: string;
  joined: number;
  lastSeen: number | null;
  lastPlayed: number | null;
  points: number;
  todayPoints: number;
  dailiesToday: number;
  played: number;
  solved: number;
  friends: number;
  groups: number;
  hidden: boolean;
}

interface Overview {
  at: number;
  totals: { players: number; activeToday: number; activeWeek: number; newThisWeek: number; dailiesToday: number; hidden: number; feedback: number };
  ai: { updated: number | null; total: number; today: number; tomorrow: number; gaps?: string[] };
  players: AdminPlayer[];
}

/** "5 min ago", "3 h ago", "2 days ago" */
export function ago(t: number | null, now = Date.now()) {
  if (!t) return 'never';
  const m = Math.round((now - t) / 60_000);
  if (m < 2) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  if (d < 30) return `${d} day${d === 1 ? '' : 's'} ago`;
  return new Date(t).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** A safe-style keypad: tap 0–9; it opens by itself once all six digits are in. */
function VaultPin({ onUnlock }: { onUnlock: (token: string) => void }) {
  const [digits, setDigits] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [shake, setShake] = useState(false);

  const submit = useCallback(
    async (pin: string) => {
      setBusy(true);
      setError('');
      const res = await fetch('/api/admin/unlock', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pin }) }).catch(() => null);
      const data = await res?.json().catch(() => null);
      setBusy(false);
      if (res?.ok && data?.token) {
        onUnlock(data.token);
        return;
      }
      setError(data?.error ?? 'Can’t reach the server.');
      setShake(true);
      window.setTimeout(() => {
        setShake(false);
        typed.current = '';
        setDigits('');
      }, 450);
    },
    [onUnlock],
  );

  // a ref keeps quick taps in order and keeps the submit out of React's state updater
  const typed = useRef('');
  const press = useCallback(
    (d: string) => {
      if (busy || typed.current.length >= PIN_LENGTH) return;
      setError('');
      typed.current += d;
      setDigits(typed.current);
      if (typed.current.length === PIN_LENGTH) submit(typed.current);
    },
    [busy, submit],
  );
  const back = useCallback(() => {
    if (busy) return;
    typed.current = typed.current.slice(0, -1);
    setDigits(typed.current);
  }, [busy]);

  // typing on a keyboard works too
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === 'Backspace') back();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [press, back]);

  const key =
    'flex h-16 w-16 items-center justify-center rounded-full border-2 border-neutral-500 bg-gradient-to-b from-neutral-700 to-neutral-900 text-2xl font-bold text-white shadow-[inset_0_2px_0_rgba(255,255,255,0.15),0_3px_0_#000] transition active:translate-y-0.5 active:shadow-[inset_0_2px_0_rgba(255,255,255,0.1)] disabled:opacity-50 sm:h-[4.5rem] sm:w-[4.5rem]';
  return (
    <div className="mx-auto max-w-sm">
      <div className="rounded-[2rem] border-4 border-neutral-600 bg-gradient-to-b from-neutral-800 to-neutral-950 p-6 text-white shadow-2xl">
        <div className="mb-5 flex flex-col items-center gap-2">
          <span className={`flex h-14 w-14 items-center justify-center rounded-full border-4 border-[#c9b458] bg-neutral-900 text-[#c9b458] ${busy ? 'animate-spin' : ''}`}>
            <LockKeyhole size={24} />
          </span>
          <h2 className="font-serif text-2xl font-black tracking-wide">Admin vault</h2>
          <p className="text-xs text-neutral-400">Enter the 6-digit PIN</p>
        </div>
        <div className={`mb-2 flex justify-center gap-3 ${shake ? 'animate-shake' : ''}`} aria-label={`${digits.length} of ${PIN_LENGTH} digits entered`}>
          {Array.from({ length: PIN_LENGTH }, (_, i) => (
            <span key={i} className={`h-4 w-4 rounded-full border-2 transition ${i < digits.length ? (error ? 'border-red-400 bg-red-400' : 'border-[#c9b458] bg-[#c9b458]') : 'border-neutral-500'}`} />
          ))}
        </div>
        <p className="mb-4 min-h-5 text-center text-sm text-red-300" role="alert">
          {error}
        </p>
        <div className="grid grid-cols-3 justify-items-center gap-4">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
            <button key={d} className={key} onClick={() => press(d)} disabled={busy}>
              {d}
            </button>
          ))}
          <span />
          <button className={key} onClick={() => press('0')} disabled={busy}>
            0
          </button>
          <button className={`${key} !text-base`} onClick={back} disabled={busy || !digits.length} aria-label="Delete last digit">
            <Delete size={22} />
          </button>
        </div>
      </div>
    </div>
  );
}

const tile = 'rounded-xl border border-rule bg-white p-4 dark:border-rule-dark dark:bg-night-2';

function Dashboard({ token, onLock }: { token: string; onLock: () => void }) {
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<'lastSeen' | 'points' | 'username' | 'joined'>('lastSeen');
  const [view, setView] = useState<'players' | 'feedback'>('players');

  const load = useCallback(async () => {
    setError('');
    const res = await fetch('/api/admin/overview', { headers: { authorization: `Bearer ${token}` } }).catch(() => null);
    if (res?.status === 403) return onLock(); // session expired
    const d = await res?.json().catch(() => null);
    if (!res?.ok) return setError(d?.error ?? 'Couldn’t load the admin data.');
    setData(d);
  }, [token, onLock]);
  useEffect(() => {
    load();
  }, [load]);

  const rows = useMemo(() => {
    const query = q.trim().toLowerCase();
    const list = (data?.players ?? []).filter((p) => !query || p.username.toLowerCase().includes(query));
    const by: Record<typeof sort, (a: AdminPlayer, b: AdminPlayer) => number> = {
      lastSeen: (a, b) => (b.lastSeen ?? 0) - (a.lastSeen ?? 0),
      points: (a, b) => b.points - a.points,
      username: (a, b) => a.username.localeCompare(b.username, 'en', { sensitivity: 'base' }),
      joined: (a, b) => b.joined - a.joined,
    };
    return [...list].sort(by[sort]);
  }, [data, q, sort]);

  const stats: [string, number | string][] = data
    ? [
        ['Players', data.totals.players],
        ['On today', data.totals.activeToday],
        ['On this week', data.totals.activeWeek],
        ['New this week', data.totals.newThisWeek],
        ['Dailies played today', data.totals.dailiesToday],
        ['Feedback', data.totals.feedback],
      ]
    : [];

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="flex flex-1 items-center gap-2 font-serif text-3xl font-black">
          <LockKeyhole size={26} /> Admin
        </h2>
        <button onClick={load} className="inline-flex items-center gap-1 rounded-full border border-rule px-3 py-1.5 text-sm font-semibold dark:border-rule-dark">
          <RefreshCw size={14} /> Refresh
        </button>
        <button onClick={onLock} className="inline-flex items-center gap-1 rounded-full bg-ink px-3 py-1.5 text-sm font-semibold text-white dark:bg-white dark:text-ink">
          <Lock size={14} /> Lock
        </button>
      </div>
      {error && <p className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800 dark:border-red-800 dark:bg-red-950 dark:text-red-200">{error}</p>}
      {!data && !error && <p className="py-10 text-center text-neutral-500">Opening the vault…</p>}
      {data && (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {stats.map(([label, value]) => (
              <div key={label} className={tile}>
                <div className="text-2xl font-bold tabular-nums">{value}</div>
                <div className="text-xs text-neutral-500">{label}</div>
              </div>
            ))}
          </div>

          <div className={`${tile} flex flex-wrap items-center gap-x-6 gap-y-1 text-sm`}>
            <span className="flex items-center gap-1.5 font-bold">
              <Sparkles size={16} /> AI puzzles
            </span>
            <span>Last run: {ago(data.ai.updated)}</span>
            <span>Today: {data.ai.today}</span>
            <span>Tomorrow: {data.ai.tomorrow}</span>
            <span className="text-neutral-500">{data.ai.total} stored</span>
            {data.ai.tomorrow === 0 && <span className="text-neutral-500">Tomorrow’s are made at about 11 pm Sydney time.</span>}
            {!!data.ai.gaps?.length && (
              <details className="w-full text-xs">
                <summary className="cursor-pointer text-neutral-600 dark:text-neutral-400">
                  Last run made none for {data.ai.gaps.length} game{data.ai.gaps.length === 1 ? '' : 's'} (those use the built-in puzzles)
                </summary>
                <ul className="mt-1 list-disc space-y-0.5 pl-5 break-words text-neutral-600 dark:text-neutral-400">
                  {data.ai.gaps.map((g) => (
                    <li key={g}>{g}</li>
                  ))}
                </ul>
              </details>
            )}
          </div>

          <div className="inline-flex rounded-full border border-rule p-0.5 text-sm font-semibold dark:border-rule-dark">
            {(['players', 'feedback'] as const).map((v) => (
              <button key={v} onClick={() => setView(v)} className={`rounded-full px-4 py-1.5 ${view === v ? 'bg-ink text-white dark:bg-white dark:text-ink' : ''}`}>
                {v === 'players' ? `Players (${data.totals.players})` : `Feedback (${data.totals.feedback})`}
              </button>
            ))}
          </div>

          {view === 'feedback' ? (
            <FeedbackList token={token} onDenied={onLock} />
          ) : (
            <section>
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <label className="relative min-w-48 flex-1">
                  <Search size={16} className="absolute top-1/2 left-3 -translate-y-1/2 text-neutral-400" />
                  <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search players" aria-label="Search players" className="w-full rounded-full border border-rule bg-white py-2 pr-3 pl-9 dark:border-rule-dark dark:bg-night-2" />
                </label>
                <select value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} aria-label="Sort players" className="rounded-full border border-rule bg-white px-3 py-2 text-sm dark:border-rule-dark dark:bg-night-2">
                  <option value="lastSeen">Last on</option>
                  <option value="points">Points</option>
                  <option value="username">Name</option>
                  <option value="joined">Newest</option>
                </select>
              </div>
              <div className="overflow-x-auto rounded-lg border border-rule dark:border-rule-dark">
                <table className="w-full text-sm">
                  <thead className="bg-neutral-100 text-left text-xs tracking-wider text-neutral-600 uppercase dark:bg-neutral-800 dark:text-neutral-400">
                    <tr>
                      <th className="px-3 py-2">Player</th>
                      <th className="px-3 py-2 text-right">Points</th>
                      <th className="px-3 py-2">Last on</th>
                      <th className="hidden px-3 py-2 text-right sm:table-cell">Today</th>
                      <th className="hidden px-3 py-2 text-right md:table-cell">Solved</th>
                      <th className="hidden px-3 py-2 text-right md:table-cell">Friends</th>
                      <th className="hidden px-3 py-2 text-right lg:table-cell">Groups</th>
                      <th className="hidden px-3 py-2 sm:table-cell">Joined</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((p) => (
                      <tr key={p.id} className="border-t border-rule dark:border-rule-dark">
                        <td className="max-w-40 px-3 py-2.5">
                          <div className="flex items-center gap-1.5 font-semibold">
                            <span className="truncate">{p.username}</span>
                            {p.hidden && <EyeOff size={13} className="shrink-0 text-neutral-400" aria-label="Hidden from leaderboards" />}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-right font-bold tabular-nums">{p.points}</td>
                        <td className="px-3 py-2.5 whitespace-nowrap text-neutral-600 dark:text-neutral-400" title={p.lastSeen ? new Date(p.lastSeen).toLocaleString('en-AU') : ''}>
                          {ago(p.lastSeen, data.at)}
                        </td>
                        <td className="hidden px-3 py-2.5 text-right tabular-nums sm:table-cell">{p.dailiesToday ? `${p.dailiesToday} · ${p.todayPoints} pts` : '–'}</td>
                        <td className="hidden px-3 py-2.5 text-right tabular-nums md:table-cell">
                          {p.solved}/{p.played}
                        </td>
                        <td className="hidden px-3 py-2.5 text-right tabular-nums md:table-cell">{p.friends}</td>
                        <td className="hidden px-3 py-2.5 text-right tabular-nums lg:table-cell">{p.groups}</td>
                        <td className="hidden px-3 py-2.5 whitespace-nowrap text-neutral-600 sm:table-cell dark:text-neutral-400">{new Date(p.joined).toLocaleDateString('en-AU', { day: 'numeric', month: 'short' })}</td>
                      </tr>
                    ))}
                    {rows.length === 0 && (
                      <tr>
                        <td colSpan={8} className="px-3 py-8 text-center text-neutral-500">
                          No players found.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              <p className="mt-2 text-xs text-neutral-500">
                Points are daily-puzzle points. <EyeOff size={11} className="inline" /> = hidden from leaderboards ({data.totals.hidden}). Updated {ago(data.at)}.
              </p>
            </section>
          )}
        </>
      )}
    </div>
  );
}

/** Clubhouse → Admin (#/admin). Locked behind the ADMIN_PIN secret; the unlock lasts 2 hours or until this tab closes. */
export function AdminPanel() {
  const [token, setToken] = useState(() => sessionStorage.getItem(SESSION_KEY) ?? '');
  const unlock = useCallback((t: string) => {
    sessionStorage.setItem(SESSION_KEY, t);
    setToken(t);
  }, []);
  const lock = useCallback(() => {
    const t = sessionStorage.getItem(SESSION_KEY);
    sessionStorage.removeItem(SESSION_KEY);
    setToken('');
    if (t) fetch('/api/admin/lock', { method: 'POST', headers: { authorization: `Bearer ${t}`, 'content-type': 'application/json' }, body: '{}' }).catch(() => {});
  }, []);
  return token ? <Dashboard token={token} onLock={lock} /> : <VaultPin onUnlock={unlock} />;
}
