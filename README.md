# The Daily Filing — daily puzzle suite

Six NYT-Games-style daily puzzles in two switchable modes, plus group play with a shared leaderboard.

| Game | 🔬 IP Australia & MedTech mode | 🌏 General mode |
| --- | --- | --- |
| 5-letter word guess (6 tries) | **Claimdle** | **Fiver** |
| Find four groups of four | **Prior Art** | **Linkage** |
| Letter-board theme words + spangram | **Patent Strands** | **Threads** |
| 5×5 mini crossword | **The Mini Filing** | **The Mini Grid** |
| Match inventions to their creators | **Patent Pioneers** | **Who Made It?** |
| Guess the invention from 5 ever-easier clues | **Spec Sleuth** | **Eureka!** |

- **MedTech mode** covers IP Australia and the Patents Act 1990, the TGA/ARTG, and Australian medtech (Cochlear, ResMed, CSIRO, spray-on skin…).
- Each game has 10+ handcrafted puzzles per mode, a **daily puzzle** picked from the date, and a **Practice & Archive** drawer to play any of them.
- Stats, streaks and in-progress boards are saved in `localStorage`, **separately for each mode**. Streaks count daily puzzles only.
- **Groups:** start a group to get a 6-character code. Friends join with the code (or an invite link). Every puzzle a member finishes scores points on a shared leaderboard. There's no time limit.

## Run locally

```bash
npm install
npm run dev
```

Groups work in `npm run dev` too: they use an in-memory store that resets when the dev server restarts.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run build` | Type-checks and builds to `dist/` |
| `npm run verify` | Checks every puzzle in both modes is well-formed and solvable |
| `npm run gen:strands` | Regenerates Strands boards after you add or edit a Strands puzzle |
| `npm run gen:dict` | Rebuilds the bundled word lists |

## Deploy to Cloudflare Pages

1. In the Cloudflare dashboard, go to **Workers & Pages → Create → Pages → Connect to Git** and pick this repo, branch **`main`**.
2. Build settings: framework preset **None** (or Vite), build command `npm run build`, output directory `dist`. Node 22 is picked up from `.nvmrc`.
3. **For groups:** create a KV namespace (**Storage & Databases → KV → Create**, e.g. `daily-filing-groups`). Then open the Pages project's **Settings → Bindings → Add → KV namespace**, set the variable name to **`GROUPS`**, choose the namespace, and redeploy.

The `functions/` folder is deployed automatically as Pages Functions (`/api/groups/*`). Without the `GROUPS` binding, all six games still work and only the Groups page shows a setup message. Routing uses `#/…` URLs, so no SPA redirect rules are needed.

## Adding puzzles

All puzzle content lives in `src/data/`:

- `medtechPuzzles.ts` / `generalPuzzles.ts`: word game, groups game, Strands and mini crossword puzzles
- `inventors.ts`: inventor-matching puzzles
- `clues.ts`: five-clue puzzles and their guess-list decoys

Append an entry, then run `npm run gen:strands` (if you touched Strands) and `npm run verify`. Strands words must total exactly 48 letters including the spangram. Mini clues are keyed by answer, and numbering is computed for you. `scripts/miniSolver.mjs` can suggest valid 5×5 fills around a seed word.
