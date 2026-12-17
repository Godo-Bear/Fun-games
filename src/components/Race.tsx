import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, Check, Flag, Timer, X } from 'lucide-react';
import { GAMES, MODE_LABEL } from '../data';
import { useApp } from '../lib/app';
import { getStats } from '../lib/stats';
import { readJSON, writeJSON } from '../lib/storage';
import { cancelRace, fetchRace, finishRace, raceMistakes, raceOutcome, readyRace, refreshMe, useSocial, type RaceView } from '../lib/social';
import { GameIcon } from './GameIcon';

export const fmtTime = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/** #/race/<id>: lobby → 5-second countdown → the puzzle, with the other player's progress up top. */
export function RaceScreen({ id, renderGame }: { id: string; renderGame: (puzzleId: string) => ReactNode }) {
  const { go } = useApp();
  const { auth } = useSocial();
  const myId = auth?.user.id ?? '';
  const [race, setRace] = useState<RaceView | null>(null);
  const [error, setError] = useState('');
  const offset = useRef(0); // server clock minus this device's clock
  const [now, setNow] = useState(Date.now());

  const take = useCallback((r: RaceView) => {
    if (r.now) offset.current = r.now - Date.now();
    setRace(r);
  }, []);

  // poll: quickly while waiting or racing, then stop once it's settled
  useEffect(() => {
    let alive = true;
    const load = () =>
      fetchRace(id)
        .then((r) => alive && take(r))
        .catch((e) => alive && setError((e as Error).message));
    load();
    const t = window.setInterval(() => {
      if (document.visibilityState === 'visible') load();
    }, 2000);
    return () => {
      alive = false;
      window.clearInterval(t);
    };
  }, [id, take]);
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(t);
  }, []);

  const serverNow = now + offset.current;
  const started = !!race?.startAt && serverNow >= race.startAt;
  const mine = race?.results[myId];

  // send my result as soon as the puzzle is finished
  useEffect(() => {
    if (!race || !started || mine || race.status !== 'live') return;
    const check = () => {
      const r = getStats(race.mode, race.game, true).results[race.puzzleId];
      if (!r || readJSON<boolean>(`race-sent:${race.id}`, false)) return;
      writeJSON(`race-sent:${race.id}`, true);
      finishRace(race.id, r.won, raceMistakes(race.game, r))
        .then((v) => {
          take(v);
          refreshMe().catch(() => {});
        })
        .catch((e) => {
          writeJSON(`race-sent:${race.id}`, false);
          setError((e as Error).message);
        });
    };
    check();
    window.addEventListener('dailyfiling:unlimited', check);
    window.addEventListener('dailyfiling:stats', check);
    return () => {
      window.removeEventListener('dailyfiling:unlimited', check);
      window.removeEventListener('dailyfiling:stats', check);
    };
  }, [race, started, mine, take]);

  if (error && !race)
    return (
      <Shell onBack={() => go('#/challenges')}>
        <p className="rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-800 dark:border-red-800 dark:bg-red-950 dark:text-red-200">{error}</p>
      </Shell>
    );
  if (!race) return <Shell onBack={() => go('#/challenges')}>{<p className="py-16 text-center text-neutral-500">Loading race…</p>}</Shell>;

  const otherId = race.from === myId ? race.to : race.from;
  const otherName = race.from === myId ? race.toName : race.fromName;
  const theirs = race.results[otherId];
  const title = `${GAMES[race.game].name[race.mode]} race`;

  // ---- lobby
  if (race.status === 'waiting' || race.status === 'cancelled' || (race.status === 'live' && !started)) {
    const countdown = race.startAt ? Math.ceil((race.startAt - serverNow) / 1000) : null;
    return (
      <Shell onBack={() => go('#/challenges')}>
        <div className="mx-auto max-w-md text-center">
          <span className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-xl text-ink" style={{ background: GAMES[race.game].color }}>
            <GameIcon game={race.game} size={30} />
          </span>
          <h1 className="font-serif text-3xl font-black">{title}</h1>
          <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
            {MODE_LABEL[race.mode].emoji} {MODE_LABEL[race.mode].short} · a brand-new puzzle · fastest solve wins, and each mistake adds 10 seconds
          </p>
          {race.status === 'cancelled' ? (
            <p className="mt-8 rounded-lg bg-neutral-100 p-4 text-sm dark:bg-neutral-800">This race was cancelled.</p>
          ) : countdown !== null ? (
            <div className="mt-10">
              <div className="animate-pop font-serif text-8xl font-black tabular-nums" key={countdown}>
                {Math.max(1, countdown)}
              </div>
              <p className="mt-2 text-sm text-neutral-500">Get ready…</p>
            </div>
          ) : (
            <>
              <div className="mt-8 grid grid-cols-2 gap-3">
                {[
                  { id: myId, name: 'You' },
                  { id: otherId, name: otherName },
                ].map((p) => (
                  <div key={p.id} className={`rounded-xl border-2 p-4 ${race.ready[p.id] ? 'border-[#6aaa64] bg-[#eaf6e8] dark:bg-[#1f3a1d]' : 'border-rule dark:border-rule-dark'}`}>
                    <div className="truncate font-bold">{p.name}</div>
                    <div className="mt-1 flex items-center justify-center gap-1 text-sm">{race.ready[p.id] ? <><Check size={15} /> Ready</> : 'Not ready'}</div>
                  </div>
                ))}
              </div>
              {!race.ready[myId] ? (
                <button
                  className="mt-6 w-full rounded-full bg-ink py-3.5 text-lg font-bold text-white dark:bg-white dark:text-ink"
                  onClick={() => readyRace(race.id).then(take).catch((e) => setError((e as Error).message))}
                >
                  I’m ready!
                </button>
              ) : (
                <p className="mt-6 text-sm text-neutral-600 dark:text-neutral-400">Waiting for {otherName}… The race starts as soon as you’re both ready.</p>
              )}
              <button
                className="mt-4 inline-flex items-center gap-1 text-sm text-neutral-500 underline"
                onClick={() => cancelRace(race.id).then(() => go('#/challenges')).catch((e) => setError((e as Error).message))}
              >
                <X size={14} /> Cancel race
              </button>
            </>
          )}
          {error && <p className="mt-4 text-sm text-red-700 dark:text-red-300">{error}</p>}
        </div>
      </Shell>
    );
  }

  // ---- racing / finished
  const outcome = raceOutcome(race, myId);
  const elapsed = race.startAt ? serverNow - race.startAt : 0;
  const line = (who: string, r: RaceView['results'][string] | undefined) =>
    r ? `${who}: ${r.won ? fmtTime(r.ms) : 'didn’t solve it'}${r.won && r.mistakes ? ` +${r.mistakes * 10}s` : ''}` : `${who}: racing…`;
  return (
    <div>
      <div
        className={`sticky top-0 z-30 flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2 text-sm font-semibold ${
          outcome === 'win' ? 'bg-[#6aaa64] text-white' : outcome === 'loss' ? 'bg-[#c0392b] text-white' : 'bg-ink text-white dark:bg-white dark:text-ink'
        }`}
        role="status"
      >
        <span className="flex items-center gap-1.5">
          {outcome ? <Flag size={16} /> : <Timer size={16} />}
          {outcome === 'win' ? 'You win! 🏆' : outcome === 'loss' ? `${otherName} wins` : outcome === 'tie' ? 'It’s a tie!' : mine ? `Done! Waiting for ${otherName}…` : fmtTime(elapsed)}
        </span>
        <span className="font-normal opacity-90">{line('You', mine)}</span>
        <span className="font-normal opacity-90">{line(otherName, theirs)}</span>
        <button className="ml-auto underline" onClick={() => go('#/challenges')}>
          Races
        </button>
      </div>
      {renderGame(race.puzzleId)}
    </div>
  );
}

function Shell({ children, onBack }: { children: ReactNode; onBack: () => void }) {
  return (
    <div className="mx-auto max-w-3xl px-4 py-6">
      <button onClick={onBack} className="mb-6 inline-flex items-center gap-1 text-sm font-semibold">
        <ArrowLeft size={16} /> Back
      </button>
      {children}
    </div>
  );
}
