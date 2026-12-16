/** Day number since 1 Jan 2026 in the player's local time zone. */
export function todayNumber(date = new Date()): number {
  const epoch = new Date(2026, 0, 1).getTime();
  const local = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  return Math.round((local - epoch) / 86_400_000);
}

/** Index of today's puzzle in a list of `count` puzzles. */
export function dailyIndex(count: number, day = todayNumber()): number {
  return ((day % count) + count) % count;
}

export function formatDate(date = new Date()) {
  return date.toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

export function formatTime(totalSeconds: number) {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

/** Deterministic shuffle using a string seed. */
export function seededShuffle<T>(items: T[], seed: string): T[] {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  let a = h >>> 0 || 1;
  const rand = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
