import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Copy, Crown, LogOut, Moon, Plus, RefreshCw, Sun, Trophy, UserPlus, Users } from 'lucide-react';
import type { GameId } from '../data/types';
import { GAMES, GAME_ORDER, MODE_LABEL } from '../data';
import { useApp } from '../lib/app';
import {
  createGroup,
  fetchGroup,
  getActiveGroup,
  getMyGroups,
  getPlayer,
  joinGroup,
  leaveGroup,
  savePlayer,
  setActiveGroup,
  syncGroup,
  type GroupView,
  type Player,
} from '../lib/groups';
import { copyText } from './GameShell';
import { useToast } from './Toast';

const MEDALS = ['🥇', '🥈', '🥉'];

function Leaderboard({ group, me }: { group: GroupView; me: Player }) {
  const { mode } = useApp();
  const [scope, setScope] = useState<'all' | 'medtech' | 'general'>('all');
  const rows = useMemo(() => {
    return Object.entries(group.members)
      .map(([id, m]) => {
        const results = Object.values(group.scores[id] ?? {}).filter((r) => scope === 'all' || r.mode === scope);
        const byGame = Object.fromEntries(GAME_ORDER.map((g) => [g, 0])) as Record<GameId, number>;
        results.forEach((r) => (byGame[r.game] = (byGame[r.game] ?? 0) + r.points));
        return {
          id,
          name: m.name,
          total: results.reduce((a, r) => a + r.points, 0),
          played: results.length,
          wins: results.filter((r) => r.won).length,
          byGame,
        };
      })
      .sort((a, b) => b.total - a.total || b.wins - a.wins || a.name.localeCompare(b.name));
  }, [group, scope]);

  return (
    <div>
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
      <div className="overflow-x-auto rounded-lg border border-rule dark:border-rule-dark">
        <table className="w-full text-sm">
          <thead className="bg-neutral-100 text-left text-xs tracking-wider text-neutral-600 uppercase dark:bg-neutral-800 dark:text-neutral-400">
            <tr>
              <th className="px-3 py-2">#</th>
              <th className="px-3 py-2">Player</th>
              <th className="px-3 py-2 text-right">Points</th>
              <th className="px-3 py-2 text-right">Solved</th>
              {GAME_ORDER.map((g) => (
                <th key={g} className="hidden px-2 py-2 text-right md:table-cell" title={GAMES[g].name[mode]}>
                  <span className="inline-block h-3 w-3 rounded-sm align-middle" style={{ background: GAMES[g].color }} /> {GAMES[g].name[mode].split(' ')[0]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.id} className={`border-t border-rule dark:border-rule-dark ${r.id === me.id ? 'bg-[#fff7d6] dark:bg-[#3b3520]' : ''}`}>
                <td className="px-3 py-2.5 font-bold">{MEDALS[i] ?? i + 1}</td>
                <td className="px-3 py-2.5 font-semibold">
                  {r.name}
                  {r.id === group.hostId && <Crown size={14} className="ml-1 inline text-[#c9b458]" aria-label="Host" />}
                  {r.id === me.id && <span className="ml-1 text-xs font-normal text-neutral-500">(you)</span>}
                </td>
                <td className="px-3 py-2.5 text-right text-base font-bold tabular-nums">{r.total}</td>
                <td className="px-3 py-2.5 text-right tabular-nums">
                  {r.wins}/{r.played}
                </td>
                {GAME_ORDER.map((g) => (
                  <td key={g} className="hidden px-2 py-2.5 text-right text-neutral-600 tabular-nums md:table-cell dark:text-neutral-400">
                    {r.byGame[g] || '–'}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <details className="mt-3 text-xs text-neutral-600 dark:text-neutral-400">
        <summary className="cursor-pointer font-semibold">How scoring works</summary>
        <ul className="mt-2 list-disc space-y-0.5 pl-5">
          <li>Every puzzle you finish (daily or archive, either mode) scores once — your first attempt counts.</li>
          <li>Word game: 70 pts for 1 guess, down to 20 for 6. Groups game & Match: 50 pts minus 10 per mistake.</li>
          <li>Strands: 50 pts minus 10 per hint (min 20). Mini: 60 pts minus 1 per 10 seconds (min 20; 10 if you used Check/Reveal). Clues: 50 pts on clue 1, down to 10 on clue 5.</li>
          <li>No time limit — play whenever you like and climb the table.</li>
        </ul>
      </details>
    </div>
  );
}

export function Groups({ initialCode }: { initialCode?: string }) {
  const { goHub, dark, toggleDark } = useApp();
  const toast = useToast();
  const [player, setPlayer] = useState<Player | null>(getPlayer);
  const [nameInput, setNameInput] = useState(player?.name ?? '');
  const [myGroups, setMyGroupsState] = useState(getMyGroups);
  const [activeCode, setActiveCode] = useState<string | null>(initialCode?.toUpperCase() ?? getActiveGroup()?.code ?? null);
  const [group, setGroup] = useState<GroupView | null>(null);
  const [joinCode, setJoinCode] = useState(initialCode?.toUpperCase() ?? '');
  const [newName, setNewName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isMember = !!(group && player && group.members[player.id]);

  const load = useCallback(
    async (code: string, sync = false) => {
      setError(null);
      try {
        const g = sync && player && getMyGroups().some((x) => x.code === code) ? await syncGroup(code, player) : await fetchGroup(code);
        setGroup(g);
      } catch (e) {
        setGroup(null);
        setError((e as Error).message);
      }
    },
    [player],
  );

  useEffect(() => {
    if (!activeCode) return;
    load(activeCode, true);
    const t = window.setInterval(() => load(activeCode), 20000);
    return () => window.clearInterval(t);
  }, [activeCode, load]);

  const run = async (fn: () => Promise<GroupView | void>) => {
    setBusy(true);
    setError(null);
    try {
      const g = await fn();
      if (g) {
        setGroup(g);
        setActiveCode(g.code);
        history.replaceState(null, '', `#/groups/${g.code}`);
      }
      setMyGroupsState(getMyGroups());
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const shareLink = group ? `${location.origin}${location.pathname}#/groups/${group.code}` : '';

  const input = 'w-full rounded-full border border-ink bg-white px-5 py-3 outline-none focus:ring-2 focus:ring-[#b4a7d6] dark:border-neutral-500 dark:bg-night-2';
  const primary = 'flex items-center justify-center gap-2 rounded-full bg-ink px-6 py-3 font-bold text-white disabled:opacity-40 dark:bg-white dark:text-ink';

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-30 border-b border-rule bg-paper/95 backdrop-blur dark:border-rule-dark dark:bg-night/95">
        <div className="mx-auto flex h-14 max-w-5xl items-center gap-2 px-2 sm:px-4">
          <button onClick={goHub} className="rounded-full p-2 hover:bg-neutral-200 dark:hover:bg-neutral-800" aria-label="Back to puzzle hub">
            <ArrowLeft size={22} />
          </button>
          <Users size={22} />
          <h1 className="flex-1 font-serif text-2xl font-black">Groups</h1>
          <button onClick={toggleDark} className="rounded-full p-2 hover:bg-neutral-200 dark:hover:bg-neutral-800" aria-label="Toggle dark mode">
            {dark ? <Sun size={20} /> : <Moon size={20} />}
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-6">
        {!player ? (
          <section className="mx-auto max-w-md text-center">
            <h2 className="font-serif text-3xl font-black">What should we call you?</h2>
            <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-400">Your name appears on group leaderboards.</p>
            <form
              className="mt-5 flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (nameInput.trim()) setPlayer(savePlayer(nameInput));
              }}
            >
              <input className={input} value={nameInput} onChange={(e) => setNameInput(e.target.value)} placeholder="Your name" maxLength={24} autoFocus />
              <button className={primary} disabled={!nameInput.trim()}>
                Continue
              </button>
            </form>
          </section>
        ) : (
          <div className="grid gap-8 lg:grid-cols-[320px_1fr]">
            <aside className="space-y-6">
              <div className="text-sm">
                Playing as <strong>{player.name}</strong>{' '}
                <button
                  className="underline"
                  onClick={() => {
                    const n = prompt('Change your display name', player.name);
                    if (n?.trim()) {
                      const p = savePlayer(n);
                      setPlayer(p);
                      myGroups.forEach((g) => joinGroup(g.code, p).catch(() => {}));
                    }
                  }}
                >
                  change
                </button>
              </div>

              <section className="rounded-xl border border-rule bg-white p-4 dark:border-rule-dark dark:bg-night-2">
                <h2 className="mb-3 flex items-center gap-2 font-bold">
                  <UserPlus size={18} /> Join a group
                </h2>
                <form
                  className="flex gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    run(() => joinGroup(joinCode.trim(), player));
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

              <section className="rounded-xl border border-rule bg-white p-4 dark:border-rule-dark dark:bg-night-2">
                <h2 className="mb-3 flex items-center gap-2 font-bold">
                  <Plus size={18} /> Start a group
                </h2>
                <form
                  className="space-y-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    run(() => createGroup(newName.trim(), player));
                    setNewName('');
                  }}
                >
                  <input className={input} value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Group name, e.g. Patent Team" maxLength={24} />
                  <button className={`${primary} w-full`} disabled={busy || !newName.trim()}>
                    Create & get a code
                  </button>
                </form>
              </section>

              {myGroups.length > 0 && (
                <section>
                  <h2 className="mb-2 text-xs font-bold tracking-widest text-neutral-500 uppercase">Your groups</h2>
                  <ul className="space-y-1.5">
                    {myGroups.map((g) => (
                      <li key={g.code}>
                        <button
                          onClick={() => {
                            setActiveCode(g.code);
                            setActiveGroup(g);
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
              {error && <div className="mb-4 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800 dark:border-red-800 dark:bg-red-950 dark:text-red-200">{error}</div>}
              {group ? (
                <div className="animate-fade-in">
                  <div className="mb-6 flex flex-wrap items-start justify-between gap-4 rounded-xl border border-rule bg-white p-5 dark:border-rule-dark dark:bg-night-2">
                    <div>
                      <div className="text-xs font-bold tracking-widest text-neutral-500 uppercase">Group</div>
                      <h2 className="font-serif text-3xl font-black">{group.name}</h2>
                      <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
                        {Object.keys(group.members).length} member{Object.keys(group.members).length === 1 ? '' : 's'} · hosted by {group.members[group.hostId]?.name ?? 'someone'} · no time limit
                      </p>
                    </div>
                    <div className="text-right">
                      <div className="text-xs font-bold tracking-widest text-neutral-500 uppercase">Join code</div>
                      <div className="font-mono text-3xl font-black tracking-[0.25em]">{group.code}</div>
                      <div className="mt-1 flex justify-end gap-2 text-xs">
                        <button
                          className="flex items-center gap-1 underline"
                          onClick={async () => toast((await copyText(`Join my puzzle group “${group.name}” with code ${group.code}: ${shareLink}`)) ? 'Invite copied!' : 'Could not copy')}
                        >
                          <Copy size={12} /> Copy invite
                        </button>
                        <button className="flex items-center gap-1 underline" onClick={() => load(group.code, true)}>
                          <RefreshCw size={12} /> Refresh
                        </button>
                      </div>
                    </div>
                  </div>

                  {!isMember ? (
                    <div className="mb-6 rounded-xl border-2 border-dashed border-ink p-5 text-center dark:border-neutral-400">
                      <p className="mb-3">You’re viewing this group. Join to add your scores to the leaderboard.</p>
                      <button className={`${primary} mx-auto`} disabled={busy} onClick={() => run(() => joinGroup(group.code, player))}>
                        Join {group.name}
                      </button>
                    </div>
                  ) : (
                    <div className="mb-6 rounded-lg bg-[#f0eefa] p-4 text-sm dark:bg-[#2b2740]">
                      🎯 Play any puzzle from the hub — your results are added here automatically. Head back and{' '}
                      <button className="font-semibold underline" onClick={goHub}>
                        start playing
                      </button>
                      .
                    </div>
                  )}

                  <Leaderboard group={group} me={player} />

                  {isMember && (
                    <button
                      className="mt-8 flex items-center gap-1.5 text-sm text-red-600 hover:underline"
                      onClick={() => {
                        if (confirm(`Leave ${group.name}? Your scores will no longer appear on its leaderboard.`))
                          run(async () => {
                            await leaveGroup(group.code, player);
                            setGroup(null);
                            setActiveCode(getActiveGroup()?.code ?? null);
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
                      Start a group to get a 6-character code. Anyone who joins with it shares one leaderboard across all six games and both modes — with no time limit.
                    </p>
                  </div>
                )
              )}
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
