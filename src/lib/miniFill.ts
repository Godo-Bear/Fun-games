// Fills a 5×5 lattice crossword (rows 1, 3, 5 across; columns 1, 3, 5 down) from a clued word list.
//   A A A A A      row 0: across 1
//   D # D # D
//   A A A A A      row 2: across 4
//   D # D # D
//   A A A A A      row 4: across 5
export function fillLattice(words: string[], rand: () => number, firstAcross: string[] = words): string[] | null {
  const shuffle = <T,>(a: T[]) => {
    const b = a.slice();
    for (let i = b.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [b[i], b[j]] = [b[j], b[i]];
    }
    return b;
  };
  const byFirst = new Map<string, string[]>();
  const byKey = new Map<string, string[]>(); // letters at positions 0, 2, 4
  for (const w of words) {
    (byFirst.get(w[0]) ?? byFirst.set(w[0], []).get(w[0])!).push(w);
    const k = w[0] + w[2] + w[4];
    (byKey.get(k) ?? byKey.set(k, []).get(k)!).push(w);
  }
  const pick = (list: string[] | undefined, used: Set<string>) => (list ? shuffle(list).find((w) => !used.has(w)) : undefined);
  let budget = 200_000;
  for (const a1 of shuffle(firstAcross)) {
    const d1s = shuffle(byFirst.get(a1[0]) ?? []);
    const d2s = shuffle(byFirst.get(a1[2]) ?? []);
    const d3s = shuffle(byFirst.get(a1[4]) ?? []);
    for (const d1 of d1s)
      for (const d2 of d2s)
        for (const d3 of d3s) {
          if (--budget < 0) return null;
          const used = new Set([a1, d1, d2, d3]);
          if (used.size < 4) continue;
          const a4 = pick(byKey.get(d1[2] + d2[2] + d3[2]), used);
          if (!a4) continue;
          used.add(a4);
          const a5 = pick(byKey.get(d1[4] + d2[4] + d3[4]), used);
          if (!a5) continue;
          return [a1, `${d1[1]}#${d2[1]}#${d3[1]}`, a4, `${d1[3]}#${d2[3]}#${d3[3]}`, a5];
        }
  }
  return null;
}
