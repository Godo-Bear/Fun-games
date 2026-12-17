import { readJSON, writeJSON } from './storage';

/** Occasional one-line tips on the home page. Kept rare on purpose. */
export type TipId = 'friends' | 'feedback';

interface TipState {
  /** first time the home page was seen on this device */
  firstSeen: number;
  /** last time any tip was shown */
  lastShown: number;
  shown: Partial<Record<TipId, number>>;
  /** used the feature, or turned the tip off: never show it again */
  done: Partial<Record<TipId, boolean>>;
}

const KEY = 'tips';
const DAY = 86_400_000;
/** no tips for the first 2 days, then at most one tip a week, each tip at most twice */
export const FIRST_TIP_AFTER = 2 * DAY;
export const TIP_GAP = 7 * DAY;
export const MAX_SHOWS = 2;
const ORDER: TipId[] = ['friends', 'feedback'];

function load(now: number): TipState {
  const s = readJSON<TipState | null>(KEY, null);
  if (s && typeof s.firstSeen === 'number') return { ...s, shown: s.shown ?? {}, done: s.done ?? {} };
  const fresh: TipState = { firstSeen: now, lastShown: 0, shown: {}, done: {} };
  writeJSON(KEY, fresh);
  return fresh;
}

/** The tip to show now, if any (also records that it was shown). `skip` lists tips that don't apply right now. */
export function takeTip(skip: TipId[] = [], now = Date.now()): TipId | null {
  const s = load(now);
  if (now - s.firstSeen < FIRST_TIP_AFTER || now - s.lastShown < TIP_GAP) return null;
  // the tip shown fewest times goes first, so the two take turns
  const options = ORDER.filter((t) => !s.done[t] && !skip.includes(t) && (s.shown[t] ?? 0) < MAX_SHOWS).sort((a, b) => (s.shown[a] ?? 0) - (s.shown[b] ?? 0));
  const tip = options[0];
  if (!tip) return null;
  writeJSON(KEY, { ...s, lastShown: now, shown: { ...s.shown, [tip]: (s.shown[tip] ?? 0) + 1 } });
  return tip;
}

export function markTipDone(tip: TipId) {
  const s = load(Date.now());
  if (!s.done[tip]) writeJSON(KEY, { ...s, done: { ...s.done, [tip]: true } });
}
