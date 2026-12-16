import { useCallback, useEffect, useMemo, useState } from 'react';
import type { GameId, Mode } from './data/types';
import { PUZZLES, dailyPuzzleId, locatePuzzle } from './data';
import { AppContext, type AppCtx } from './lib/app';
import { readJSON, writeJSON } from './lib/storage';
import { dailyIndex } from './lib/daily';
import { ToastProvider } from './components/Toast';
import { Hub } from './components/Hub';
import { Groups } from './components/Groups';
import { Wordle } from './games/Wordle';
import { Connections } from './games/Connections';
import { Strands } from './games/Strands';
import { Mini } from './games/Mini';
import { Inventors } from './games/Inventors';
import { Clues } from './games/Clues';

type Route = { screen: 'hub' } | { screen: 'play'; id: string } | { screen: 'groups'; code?: string };

function parseHash(): Route {
  const h = location.hash.replace(/^#\/?/, '');
  const [a, b] = h.split('/');
  if (a === 'play' && b && locatePuzzle(b)) return { screen: 'play', id: b };
  if (a === 'groups') return { screen: 'groups', code: b };
  return { screen: 'hub' };
}

function GameScreen({ id }: { id: string }) {
  const loc = locatePuzzle(id)!;
  const { mode, game, index } = loc;
  const list = PUZZLES[mode][game];
  const isDaily = dailyIndex(list.length) === index;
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
  }
}

export function App() {
  const [route, setRoute] = useState<Route>(parseHash);
  const [mode, setModeState] = useState<Mode>(() => readJSON<Mode>('mode', 'medtech'));
  const [dark, setDark] = useState<boolean>(() => readJSON<boolean>('dark', window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false));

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
      const loc = locatePuzzle(route.id);
      if (loc && loc.mode !== mode) setModeState(loc.mode);
    }
  }, [route, mode]);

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
      playDaily: (m: Mode, g: GameId) => navigate(`#/play/${dailyPuzzleId(m, g)}`),
    }),
    [mode, dark, navigate],
  );

  return (
    <AppContext.Provider value={ctx}>
      <ToastProvider>
        {route.screen === 'play' ? (
          <GameScreen key={route.id} id={route.id} />
        ) : route.screen === 'groups' ? (
          <Groups key={route.code ?? ''} initialCode={route.code} />
        ) : (
          <Hub onOpenGroups={() => navigate('#/groups')} />
        )}
      </ToastProvider>
    </AppContext.Provider>
  );
}
