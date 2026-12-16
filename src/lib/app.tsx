import { createContext, useContext } from 'react';
import type { GameId, Mode } from '../data/types';

export interface AppCtx {
  mode: Mode;
  setMode: (m: Mode) => void;
  dark: boolean;
  toggleDark: () => void;
  goHub: () => void;
  play: (puzzleId: string) => void;
  playDaily: (mode: Mode, game: GameId) => void;
  /** Navigate to a hash route, e.g. '#/friends' */
  go: (hash: string) => void;
}

export const AppContext = createContext<AppCtx>(null as unknown as AppCtx);
export const useApp = () => useContext(AppContext);
