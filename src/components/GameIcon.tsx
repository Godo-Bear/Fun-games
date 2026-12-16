import type { GameId } from '../data/types';

// Hand-drawn icons for each game, drawn in currentColor so they sit on the game's colour.
const S = { fill: 'none', stroke: 'currentColor', strokeWidth: 3, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

function Lodged() {
  // a 3×3 slice of the guess grid, some tiles solved
  const filled = new Set([0, 2, 4, 6, 7, 8]);
  return (
    <>
      {Array.from({ length: 9 }, (_, i) => (
        <rect key={i} x={7 + (i % 3) * 12.5} y={7 + Math.floor(i / 3) * 12.5} width={9} height={9} rx={1.5} {...S} strokeWidth={2} fill={filled.has(i) ? 'currentColor' : 'none'} />
      ))}
    </>
  );
}

function CommonKnowledge() {
  // one solved group bar, then the remaining tiles
  return (
    <>
      <rect x={5} y={5} width={38} height={9} rx={3} fill="currentColor" />
      {Array.from({ length: 12 }, (_, i) => (
        <rect key={i} x={5.5 + (i % 4) * 10} y={18.5 + Math.floor(i / 4) * 9.5} width={7} height={6} rx={1.5} {...S} strokeWidth={2} />
      ))}
    </>
  );
}

function Sutures() {
  // a grid of letter cells with a thread stitched through some of them
  const cells = [8, 24, 40];
  const path: [number, number][] = [[8, 40], [24, 40], [24, 24], [40, 24], [40, 8]];
  const onPath = (x: number, y: number) => path.some(([px, py]) => px === x && py === y);
  return (
    <>
      <polyline points={path.map((p) => p.join(',')).join(' ')} {...S} strokeWidth={6} />
      {cells.flatMap((y) =>
        cells.map((x) =>
          onPath(x, y) ? (
            <circle key={`${x}-${y}`} cx={x} cy={y} r={5.5} fill="currentColor" />
          ) : (
            <circle key={`${x}-${y}`} cx={x} cy={y} r={4.5} {...S} strokeWidth={2.2} />
          ),
        ),
      )}
    </>
  );
}

function MiniSpec() {
  // a 5×5 lattice crossword
  const black = [6, 8, 16, 18];
  return (
    <>
      <rect x={4} y={4} width={40} height={40} rx={2} {...S} />
      {[1, 2, 3, 4].map((k) => (
        <g key={k}>
          <line x1={4 + k * 8} y1={4} x2={4 + k * 8} y2={44} {...S} strokeWidth={1.5} />
          <line x1={4} y1={4 + k * 8} x2={44} y2={4 + k * 8} {...S} strokeWidth={1.5} />
        </g>
      ))}
      {black.map((i) => (
        <rect key={i} x={4 + (i % 5) * 8} y={4 + Math.floor(i / 5) * 8} width={8} height={8} fill="currentColor" />
      ))}
    </>
  );
}

function Brainchild() {
  // matching: ideas on the left linked to people on the right
  return (
    <>
      <path d="M12 10 L36 38 M12 24 L36 10 M12 38 L36 24" {...S} strokeWidth={2.5} />
      {[10, 24, 38].map((y) => (
        <g key={y}>
          <circle cx={9} cy={y} r={4.5} fill="currentColor" />
          <circle cx={39} cy={y} r={4.5} {...S} strokeWidth={2.5} fill="none" />
        </g>
      ))}
    </>
  );
}

function SpecSleuth() {
  // a magnifying glass over a question mark
  return (
    <>
      <circle cx={20} cy={20} r={13} {...S} />
      <path d="M29.5 29.5 L42 42" {...S} strokeWidth={6} />
      <path d="M15.5 16 a4.5 4.5 0 1 1 6.5 4 c-1.6 0.9 -2 1.8 -2 3.5" {...S} strokeWidth={2.6} />
      <circle cx={20} cy={28} r={1.6} fill="currentColor" />
    </>
  );
}

function ClaimBuilder() {
  // numbered claim lines, the last one sliding into place
  return (
    <>
      <path d="M6 9 h4" {...S} strokeWidth={2.5} />
      <rect x={13} y={5} width={29} height={8} rx={2} fill="currentColor" />
      <rect x={17} y={17} width={25} height={7} rx={2} {...S} strokeWidth={2.2} />
      <rect x={17} y={28} width={25} height={7} rx={2} {...S} strokeWidth={2.2} />
      <rect x={11} y={39} width={25} height={7} rx={2} fill="currentColor" opacity={0.85} />
      <path d="M37 42.5 h6 m-3 -3 l3 3 l-3 3" {...S} strokeWidth={2.2} />
    </>
  );
}

const ICONS: Record<GameId, () => React.JSX.Element> = {
  wordle: Lodged,
  connections: CommonKnowledge,
  strands: Sutures,
  mini: MiniSpec,
  inventors: Brainchild,
  clues: SpecSleuth,
  claims: ClaimBuilder,
};

export function GameIcon({ game, size = 48, className }: { game: GameId; size?: number; className?: string }) {
  const Icon = ICONS[game];
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} className={className} aria-hidden>
      <Icon />
    </svg>
  );
}
