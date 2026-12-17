import type { Mode } from '../data/types';
import { GAME_ORDER } from '../data';
import { getStats } from './stats';
import { todayNumber } from './daily';
import type { Me } from './social';

/** Streak milestones, each with a badge. */
export const MILESTONES = [3, 7, 30, 100] as const;
/** Days in a row that earn a streak freeze, and how many can be saved up. */
export const FREEZE_EVERY = 7;
export const MAX_FREEZES = 2;

export interface DailyStreak {
  /** days in a row with at least one daily played (a frozen day keeps the streak but doesn't add to it) */
  current: number;
  best: number;
  freezes: number;
  /** a freeze has saved the streak at some point */
  usedFreeze: boolean;
  playedToday: boolean;
  /** next milestone to aim for, or null past the last one */
  next: number | null;
  /** days, Monday to Sunday, with a daily played in at least one full week */
  perfectWeek: boolean;
}

/** Pure streak maths, so it can be tested: `days` are day numbers with a daily played. */
export function streakFromDays(days: Set<number>, today: number): DailyStreak {
  let current = 0;
  let best = 0;
  let freezes = 0;
  let towardFreeze = 0;
  let usedFreeze = false;
  const sorted = [...days].filter((d) => d <= today).sort((a, b) => a - b);
  if (sorted.length) {
    for (let d = sorted[0]; d <= today; d++) {
      if (days.has(d)) {
        current++;
        towardFreeze++;
        if (towardFreeze === FREEZE_EVERY) {
          freezes = Math.min(MAX_FREEZES, freezes + 1);
          towardFreeze = 0;
        }
      } else if (d === today) {
        // today isn't over yet: the streak is still alive
      } else if (current > 0 && freezes > 0) {
        freezes--;
        usedFreeze = true;
      } else {
        current = 0;
        towardFreeze = 0;
      }
      best = Math.max(best, current);
    }
  }
  // a Monday-to-Sunday week with a daily every day (weeks start on Monday; day 0 was a Thursday)
  const perWeek = new Map<number, number>();
  for (const d of days) perWeek.set(Math.floor((d + 3) / 7), (perWeek.get(Math.floor((d + 3) / 7)) ?? 0) + 1);
  const perfectWeek = [...perWeek.entries()].some(([w, n]) => n === 7 && w * 7 + 3 <= today);
  return { current, best, freezes, usedFreeze, playedToday: days.has(today), next: MILESTONES.find((m) => m > current) ?? null, perfectWeek };
}

/** Day numbers with a daily played, from this device and (if signed in) the account. */
export function dailyDays(me?: Me | null): Set<number> {
  const days = new Set<number>();
  for (const mode of ['medtech', 'general'] as Mode[])
    for (const game of GAME_ORDER) for (const r of Object.values(getStats(mode, game).results)) if (r.day !== undefined) days.add(r.day);
  for (const r of Object.values(me?.results ?? {})) if (r.day !== undefined) days.add(r.day);
  return days;
}

export const dailyStreak = (me?: Me | null) => streakFromDays(dailyDays(me), todayNumber());
