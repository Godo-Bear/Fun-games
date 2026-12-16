import { useEffect, useState } from 'react';

const PREFIX = 'dailyfiling:';

export function readJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function writeJSON(key: string, value: unknown) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    /* storage full or unavailable — ignore */
  }
}

/** Removes every key whose name (after the prefix) starts with one of these. */
export function removeKeysStartingWith(...starts: string[]) {
  try {
    for (const k of Object.keys(localStorage)) if (k.startsWith(PREFIX) && starts.some((s) => k.slice(PREFIX.length).startsWith(s))) localStorage.removeItem(k);
  } catch {
    /* ignore */
  }
}

export function removeKey(key: string) {
  try {
    localStorage.removeItem(PREFIX + key);
  } catch {
    /* ignore */
  }
}

/**
 * useState that persists to localStorage. The key is read once on mount:
 * components that switch puzzles are re-mounted with a React `key`.
 */
export function usePersistentState<T>(key: string, initial: () => T) {
  const [state, setState] = useState<T>(() => readJSON<T>(key, initial()));
  useEffect(() => {
    writeJSON(key, state);
  }, [key, state]);
  return [state, setState] as const;
}
