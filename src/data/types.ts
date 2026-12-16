// Shared puzzle schemas. Add new puzzles to medtechPuzzles.ts / generalPuzzles.ts.

export type Mode = 'medtech' | 'general';
export type GameId = 'wordle' | 'connections' | 'strands' | 'mini' | 'inventors' | 'clues' | 'claims';

export interface WordlePuzzle {
  id: string;
  /** 5-letter answer, uppercase */
  answer: string;
  /** Short fact shown after the game */
  blurb?: string;
}

export interface ConnectionsGroup {
  /** 0 = yellow (easiest) … 3 = purple (trickiest) */
  level: 0 | 1 | 2 | 3;
  category: string;
  words: [string, string, string, string];
}

export interface ConnectionsPuzzle {
  id: string;
  groups: [ConnectionsGroup, ConnectionsGroup, ConnectionsGroup, ConnectionsGroup];
}

export interface StrandsPuzzle {
  id: string;
  /** The cryptic theme clue shown above the board */
  clue: string;
  /** Spans two opposite sides of the board; no spaces */
  spangram: string;
  /** Theme words; spangram + words must total exactly 48 letters */
  words: string[];
}

/** Board produced by scripts/strandsGen.ts */
export interface StrandsLayout {
  /** 8 rows × 6 letters */
  rows: string[];
  /** paths[0] = spangram, paths[i] = words[i-1]; each cell is row * 6 + col */
  paths: number[][];
}

export interface MiniPuzzle {
  id: string;
  title: string;
  /** 5 rows of 5 chars; '#' marks a black square */
  grid: string[];
  /** Clues keyed by the answer they clue, e.g. { STENT: 'Mesh tube…' } — numbering is computed automatically */
  clues: Record<string, string>;
}

export interface InventorPair {
  invention: string;
  /** Extra context shown under the invention (must not give the creator away) */
  detail: string;
  /** Creator(s) — must be unique within a puzzle */
  inventor: string;
  /** Where it happened, shown after a correct match */
  place: string;
  fact: string;
}

export interface InventorsPuzzle {
  id: string;
  title: string;
  pairs: InventorPair[];
}

/** Claim Construction: put the pieces of a claim back in order. */
export interface ClaimPuzzle {
  id: string;
  /** What the claim is for, shown above the board */
  title: string;
  /** The pieces in their correct order: preamble, "comprising:", then each feature.
   *  Each feature after the first must refer back ("the …") to something the piece before it introduced ("a …"),
   *  so there is only one valid order. */
  parts: string[];
  /** A line shown after the round */
  fact: string;
}

export interface CluePuzzle {
  id: string;
  /** Canonical answer; must appear in the mode's guess list */
  answer: string;
  /** Five clues, hardest first */
  clues: [string, string, string, string, string];
  fact: string;
}

export interface PuzzleSet {
  wordle: WordlePuzzle[];
  connections: ConnectionsPuzzle[];
  strands: StrandsPuzzle[];
  mini: MiniPuzzle[];
  inventors: InventorsPuzzle[];
  clues: CluePuzzle[];
  claims: ClaimPuzzle[];
  /** Extra (wrong) options offered in the clue game's guess list */
  clueDecoys: string[];
}
