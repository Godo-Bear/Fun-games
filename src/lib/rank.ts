// Monthly ranks, shared by the app and the server (no imports, so both can use it).
//
// Daily-puzzle points earned in a calendar month climb you through the tiers. The numbers are set for a
// casual player. Each game has three dailies a day (Easy, Medium, Hard); someone who plays a few on work
// breaks (about 200 points a day) reaches Master or Grandmaster in a month. When a new month starts you
// drop one tier (Diamond → Gold), then climb again with that month's points. Once ranked, you never go
// below Bronze.

export const TIERS = [
  { id: 'bronze', name: 'Bronze', emoji: '🥉', min: 0 },
  { id: 'silver', name: 'Silver', emoji: '🥈', min: 200 },
  { id: 'gold', name: 'Gold', emoji: '🥇', min: 650 },
  { id: 'diamond', name: 'Diamond', emoji: '💎', min: 1350 },
  { id: 'master', name: 'Master', emoji: '🌟', min: 2250 },
  { id: 'grandmaster', name: 'Grandmaster', emoji: '🔮', min: 3600 },
  { id: 'legend', name: 'Legend', emoji: '🏆', min: 5400 },
] as const;

export type TierId = (typeof TIERS)[number]['id'];

export interface RankInfo {
  /** index into TIERS */
  tier: number;
  id: TierId;
  name: string;
  emoji: string;
  /** daily points earned so far this month */
  monthPoints: number;
  /** the tier this month started at (one below last month's) */
  floor: number;
  /** points this month needed for the next tier, or null at the top tier */
  nextAt: number | null;
  /** last day number of this month (ranks drop the day after) */
  monthEnd: number;
}

const DAY_MS = 86_400_000;
const EPOCH = Date.UTC(2026, 0, 1);

/** Day numbers count from 1 Jan 2026. Returns a month index (Jan 2026 = 0). */
export function monthOfDay(day: number): number {
  const d = new Date(EPOCH + day * DAY_MS);
  return (d.getUTCFullYear() - 2026) * 12 + d.getUTCMonth();
}

/** Last day number of a month index. */
function lastDayOfMonth(month: number): number {
  const firstOfNext = Date.UTC(2026 + Math.floor((month + 1) / 12), (month + 1) % 12, 1);
  return Math.round((firstOfNext - EPOCH) / DAY_MS) - 1;
}

function tierForPoints(points: number): number {
  let t = 0;
  TIERS.forEach((tier, i) => {
    if (points >= tier.min) t = i;
  });
  return t;
}

/**
 * Rank from a player's daily results ({ day, points }). `today` is today's day number.
 * Returns null for someone who has never scored a daily point.
 */
export function rankFor(results: { day?: number; points: number }[], today: number): RankInfo | null {
  const byMonth = new Map<number, number>();
  for (const r of results) {
    if (r.day === undefined || r.points <= 0 || r.day > today + 2) continue;
    const m = monthOfDay(r.day);
    byMonth.set(m, (byMonth.get(m) ?? 0) + r.points);
  }
  if (!byMonth.size) return null;
  const current = monthOfDay(today);
  const first = Math.min(...byMonth.keys());
  let tier = -1;
  let floor = 0;
  for (let m = first; m <= current; m++) {
    floor = Math.max(0, tier - 1);
    tier = Math.max(floor, tierForPoints(byMonth.get(m) ?? 0));
  }
  const monthPoints = byMonth.get(current) ?? 0;
  const next = TIERS[tier + 1];
  return {
    tier,
    id: TIERS[tier].id,
    name: TIERS[tier].name,
    emoji: TIERS[tier].emoji,
    monthPoints,
    floor,
    nextAt: next ? next.min : null,
    monthEnd: lastDayOfMonth(current),
  };
}

/** Week number with weeks starting on Monday (day 0, 1 Jan 2026, was a Thursday). */
export const weekOfDay = (day: number) => Math.floor((day + 3) / 7);
