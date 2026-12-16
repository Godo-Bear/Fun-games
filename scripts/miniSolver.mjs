// Helper used while authoring Mini crosswords: fills a 5x5 pattern with common words.
// Usage: node scripts/miniSolver.mjs '<pattern rows joined by />' 'A1=WORD,D2=WORD' [seed] [count]
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const set = new Set();
for (const t of [10, 20]) for (const v of ['english', 'american', 'australian'])
  for (const w of require(`wordlist-english/${v}-words-${t}.json`)) if (/^[a-z]{3,5}$/.test(w)) set.add(w.toUpperCase());
const extra = (process.env.EXTRA || 'STENT,CLAIM,PRIOR,GRAFT,VALVE,PROBE,LASER,NOVEL,SCOPE,TRIAL,GRANT,LAPSE,ARTG,SPEC,XRAY,SWAB,GAUZE,SERUM,PULSE,DOSE,SCAN,LENS,VEIN,ASSAY,CLAMP,TGA,PCT,ECG,MRI,ICU,ACT,FEE,FILE,DEED,LAB,PUMP,ORAL,TEST,AUS,IP,NOVO,USE').split(',').filter(Boolean);
extra.forEach((w) => set.add(w));
const banned = new Set((process.env.BAN || '').split(',').filter(Boolean));
const words = [...set].filter((w) => !banned.has(w));

const rows = process.argv[2].split('/');
const seeds = Object.fromEntries((process.argv[3] || '').split(',').filter(Boolean).map((s) => s.split('=')));
let seed = Number(process.argv[4] || 1);
const count = Number(process.argv[5] || 3);
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const shuffled = words.map((w) => [rnd(), w]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);

const N = 5; const slots = []; let num = 0; const numbers = {};
for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
  if (rows[r][c] === '#') continue;
  const a = (c === 0 || rows[r][c - 1] === '#') && c + 1 < N && rows[r][c + 1] !== '#';
  const d = (r === 0 || rows[r - 1][c] === '#') && r + 1 < N && rows[r + 1][c] !== '#';
  if (a || d) num++;
  if (a) { const cells = []; for (let k = c; k < N && rows[r][k] !== '#'; k++) cells.push([r, k]); slots.push({ id: 'A' + num, cells }); }
  if (d) { const cells = []; for (let k = r; k < N && rows[k][c] !== '#'; k++) cells.push([k, c]); slots.push({ id: 'D' + num, cells }); }
}
const grid = rows.map((r) => r.split('').map((ch) => (ch === '#' ? '#' : '.')));
const used = new Set();
for (const s of slots) if (seeds[s.id]) { s.cells.forEach(([r, c], i) => (grid[r][c] = seeds[s.id][i])); }
const results = []; let nodes = 0;
function pat(s) { return s.cells.map(([r, c]) => grid[r][c]).join(''); }
function cands(s) { const p = pat(s); return shuffled.filter((w) => w.length === p.length && !used.has(w) && [...p].every((ch, i) => ch === '.' || ch === w[i])); }
function solve() {
  if (results.length >= count) return;
  let best = null, bc = null;
  for (const s of slots) { const p = pat(s); if (!p.includes('.')) continue; const cs = cands(s); if (!best || cs.length < bc.length) { best = s; bc = cs; } if (!cs.length) return; }
  if (!best) {
    const all = slots.map(pat); if (all.some((w) => !set.has(w) && !extra.includes(w))) return; if (new Set(all).size !== all.length) return;
    results.push(grid.map((r) => r.join('')).join('/') + '  ' + slots.map((s) => s.id + ':' + pat(s)).join(' ')); return;
  }
  if (++nodes > 3e5) return;
  for (const w of bc) {
    const prev = best.cells.map(([r, c]) => grid[r][c]);
    best.cells.forEach(([r, c], i) => (grid[r][c] = w[i])); used.add(w);
    solve();
    used.delete(w); best.cells.forEach(([r, c], i) => (grid[r][c] = prev[i]));
    if (results.length >= count) return;
  }
}
if (process.env.DEBUG) console.log(slots.map(s=>s.id+":"+pat(s)+":"+cands(s).length).join(" "));
solve();
console.log(results.join('\n') || 'NO SOLUTION');
