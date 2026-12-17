import { useCallback, useEffect, useMemo, useState } from 'react';
import type { GameId, Mode } from './data/types';
import { FeedbackInbox } from './components/Feedback';
import { RaceScreen } from './components/Race';
import { PUZZLES, locatePuzzle } from './data';
import { AppContext, type AppCtx } from './lib/app';
import { readJSON, writeJSON } from './lib/storage';
import { ToastProvider } from './components/Toast';
import { Hub } from './components/Hub';
import { Clubhouse, type ClubTab } from './components/Clubhouse';
import { getAuth, pushResults, useSocial } from './lib/social';
import { Welcome } from './components/Welcome';
import { refreshAiPool, AI_POOL_EVENT } from './lib/aiPool';
import { todaysDailyId } from './lib/dailyId';
import { todayNumber } from './lib/daily';
import { parseUnlimited, unlimitedMini, unlimitedPuzzle, unlimitedStrands } from './lib/unlimited';
import type { ClaimPuzzle, CluePuzzle, ConnectionsPuzzle, InventorsPuzzle, WordlePuzzle } from './data/types';
import { Wordle } from './games/Wordle';
import { Connections } from './games/Connections';
import { Strands } from './games/Strands';
import { Mini } from './games/Mini';
import { Inventors } from './games/Inventors';
import { Clues } from './games/Clues';
import { Claims } from './games/Claims';

type Route = { screen: 'hub' } | { screen: 'inbox' } | { screen: 'race'; id: string } | { screen: 'play'; id: string } | { screen: 'club'; tab: ClubTab; code?: string };
const TABS: ClubTab[] = ['daily', 'groups', 'friends', 'challenges', 'profile', 'login', 'admin'];

function parseHash(): Route {
  const h = location.hash.replace(/^#\/?/, '');
  const [a, b] = h.split('/');
  if (a === 'play' && b && (locatePuzzle(b) || parseUnlimited(b))) return { screen: 'play', id: b };
  if (a === 'feedback-inbox') return { screen: 'inbox' };
  if (a === 'race' && b && /^[a-f0-9]{16}$/.test(b)) return { screen: 'race', id: b };
  if (TABS.includes(a as ClubTab)) return { screen: 'club', tab: a as ClubTab, code: a === 'groups' ? b?.toUpperCase() : undefined };
  return { screen: 'hub' };
}

/** Strands and Mini rounds are generated after a first paint, so the "building" message shows on slow phones. */
function UnlimitedBoard({ id, mode, game, isDaily }: { id: string; mode: Mode; game: 'strands' | 'mini'; isDaily: boolean }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setReady(true), 30);
    return () => window.clearTimeout(t);
  }, []);
  const built = useMemo(() => (ready ? (game === 'strands' ? unlimitedStrands(mode, id) : unlimitedMini(mode, id)) : null), [ready, game, mode, id]);
  if (!built) return <p className="py-24 text-center text-neutral-500">Building a fresh {game === 'strands' ? 'board' : 'grid'}…</p>;
  const props = { mode, index: isDaily ? todayNumber() : -1, isDaily };
  if ('layout' in built) return <Strands {...props} puzzle={built.puzzle} layout={built.layout} />;
  return <Mini {...props} puzzle={isDaily && built.title === 'Unlimited grid' ? { ...built, title: 'Today’s grid' } : built} />;
}

function GameScreen({ id }: { id: string }) {
  const unl = parseUnlimited(id);
  // today's daily is an AI-made puzzle or a round generated for today; any other round is practice
  const daily = unl ? id === todaysDailyId(unl.mode, unl.game) : false;
  if (unl?.game === 'strands' || unl?.game === 'mini') return <UnlimitedBoard key={id} id={id} mode={unl.mode} game={unl.game} isDaily={daily} />;
  if (unl) {
    const props = { mode: unl.mode, index: daily ? todayNumber() : -1, isDaily: daily };
    const puzzle = unlimitedPuzzle(unl.mode, unl.game, id);
    if (unl.game === 'wordle') return <Wordle {...props} puzzle={puzzle as WordlePuzzle} />;
    if (unl.game === 'connections') return <Connections {...props} puzzle={puzzle as ConnectionsPuzzle} />;
    if (unl.game === 'clues') return <Clues {...props} puzzle={puzzle as CluePuzzle} />;
    if (unl.game === 'claims') return <Claims {...props} puzzle={puzzle as ClaimPuzzle} />;
    return <Inventors {...props} puzzle={puzzle as InventorsPuzzle} />;
  }
  const loc = locatePuzzle(id)!;
  const { mode, game, index } = loc;
  const isDaily = id === todaysDailyId(mode, game);
  const props = { mode, index, isDaily };
  switch (game) {
    case 'wordle':
      return <Wordle {...props} puzzle={PUZZLES[mode].wordle[index]} />;
    case 'connections':
      return <Connections {...props} puzzle={PUZZLES[mode].connections[index]} />;
    case 'strands':
      return <Strands {...props} puzzle={PUZZLES[mode].strands[index]} />;
    case 'mini':
      return <Mini {...props} puzzle={PUZZLES[mode].mini[index]} />;
    case 'inventors':
      return <Inventors {...props} puzzle={PUZZLES[mode].inventors[index]} />;
    case 'clues':
      return <Clues {...props} puzzle={PUZZLES[mode].clues[index]} />;
    case 'claims':
      return <Claims {...props} puzzle={PUZZLES[mode].claims[index]} />;
  }
}

export function App() {
  const [route, setRoute] = useState<Route>(parseHash);
  const { auth } = useSocial();
  const [mode, setModeState] = useState<Mode>(() => (readJSON<Mode>('mode', 'medtech') === 'general' ? 'general' : 'medtech'));
  const [dark, setDark] = useState<boolean>(() => readJSON<boolean>('dark', window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false));

  // pick up last night's AI-made puzzles (cached on the device, checked every few hours)
  const [, setPoolVersion] = useState(0);
  useEffect(() => {
    const onPool = () => setPoolVersion((v) => v + 1); // today's daily may have just arrived
    window.addEventListener(AI_POOL_EVENT, onPool);
    refreshAiPool();
    const t = window.setInterval(() => refreshAiPool(), 5 * 60 * 1000);
    return () => {
      window.removeEventListener(AI_POOL_EVENT, onPool);
      window.clearInterval(t);
    };
  }, []);

  useEffect(() => {
    const onHash = () => setRoute(parseHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#121213' : '#FAF9F6');
    writeJSON('dark', dark);
  }, [dark]);

  // keep the selected mode in step with the puzzle being played
  useEffect(() => {
    if (route.screen === 'play') {
      const loc = locatePuzzle(route.id) ?? parseUnlimited(route.id);
      if (loc && loc.mode !== mode) setModeState(loc.mode);
    }
  }, [route, mode]);

  // sync results & social data when signed in (on load, then every minute)
  useEffect(() => {
    const sync = () => {
      if (getAuth() && document.visibilityState === 'visible') pushResults().catch(() => {});
    };
    sync();
    const t = window.setInterval(sync, 60000);
    document.addEventListener('visibilitychange', sync);
    return () => {
      window.clearInterval(t);
      document.removeEventListener('visibilitychange', sync);
    };
  }, []);

  useEffect(() => {
    writeJSON('mode', mode);
  }, [mode]);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [route]);

  const navigate = useCallback((hash: string) => {
    if (location.hash !== hash) location.hash = hash;
    else setRoute(parseHash());
  }, []);

  const ctx: AppCtx = useMemo(
    () => ({
      mode,
      setMode: setModeState,
      dark,
      toggleDark: () => setDark((d) => !d),
      goHub: () => navigate('#/'),
      play: (id: string) => navigate(`#/play/${id}`),
      playDaily: (m: Mode, g: GameId) => navigate(`#/play/${todaysDailyId(m, g)}`),
      go: navigate,
    }),
    [mode, dark, navigate],
  );

  return (
    <AppContext.Provider value={ctx}>
      <ToastProvider>
        {route.screen === 'inbox' ? (
          <FeedbackInbox />
        ) : !auth && route.screen !== 'club' ? (
          <Welcome />
        ) : route.screen === 'race' ? (
          <RaceScreen key={route.id} id={route.id} renderGame={(pid) => <GameScreen key={pid} id={pid} />} />
        ) : route.screen === 'play' ? (
          <GameScreen key={route.id} id={route.id} />
        ) : route.screen === 'club' ? (
          <Clubhouse key={route.tab + (route.code ?? '')} tab={route.tab} code={route.code} />
        ) : (
          <Hub />
        )}
      </ToastProvider>
    </AppContext.Provider>
  );
}
