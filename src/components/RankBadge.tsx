import { TIERS, type TierId } from '../lib/rank';

const STYLE: Record<TierId, string> = {
  bronze: 'bg-[#f3e0cf] text-[#7a4a22] dark:bg-[#4a3222] dark:text-[#f0c9a5]',
  silver: 'bg-[#e9edf1] text-[#4a5560] dark:bg-[#39424b] dark:text-[#d6dde4]',
  gold: 'bg-[#fff1c2] text-[#7a5d00] dark:bg-[#4a3d10] dark:text-[#ffe28a]',
  diamond: 'bg-[#dff4ff] text-[#0b5f8a] dark:bg-[#123d52] dark:text-[#9fe0ff]',
  master: 'bg-[#fff4d6] text-[#8a5a00] dark:bg-[#4d3a0d] dark:text-[#ffd166]',
  grandmaster: 'bg-[#efe3ff] text-[#5b2a9e] dark:bg-[#3a2452] dark:text-[#d7b8ff]',
  legend: 'bg-gradient-to-r from-[#ffd36e] to-[#ff8a5b] text-[#4a1d00] dark:from-[#7a5200] dark:to-[#7a2e10] dark:text-[#ffe2b8]',
};

/** A small rank pill, e.g. "💎 Diamond". `short` shows just the emoji. */
export function RankBadge({ rank, short }: { rank: TierId | null | undefined; short?: boolean }) {
  if (!rank) return null;
  const tier = TIERS.find((t) => t.id === rank)!;
  if (short)
    return (
      <span className="ml-1 inline-block" title={`${tier.name} rank`} aria-label={`${tier.name} rank`}>
        {tier.emoji}
      </span>
    );
  return <span className={`ml-1.5 inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 align-middle text-[11px] font-bold whitespace-nowrap ${STYLE[rank]}`}>{tier.emoji} {tier.name}</span>;
}
