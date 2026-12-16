# The Daily Filing — daily puzzle suite

Six NYT-Games-style daily puzzles in two switchable modes, plus player accounts, friends, head-to-head challenges and group leaderboards.

| Game | 🔬 IP Australia & MedTech mode | 🌏 General mode |
| --- | --- | --- |
| 5-letter word guess (6 tries) | **Claimdle** | **Fiver** |
| Find four groups of four | **Prior Art** | **Linkage** |
| Letter-board theme words + spangram | **Patent Strands** | **Threads** |
| 5×5 mini crossword | **The Mini Filing** | **The Mini Grid** |
| Match inventions to their creators | **Patent Pioneers** | **Who Made It?** |
| Guess the invention from 5 ever-easier clues | **Spec Sleuth** | **Eureka!** |

- **MedTech mode** covers IP Australia and the Patents Act 1990, the TGA/ARTG, and Australian medtech (Cochlear, ResMed, CSIRO, spray-on skin…).
- Each mode has 30 handcrafted clue-game puzzles, 20 each for the word game, Strands and the Mini, and 10 for Connections and the inventor match. Each game has a **daily puzzle** picked from the date, and a **Practice & Archive** drawer to play any of them.
- Stats, streaks and in-progress boards are saved in `localStorage`, **separately for each mode**. Streaks count daily puzzles only.
- **Groups:** start a group to get a 6-character code. Friends join with the code (or an invite link). Every puzzle a member finishes scores points on a shared leaderboard. There's no time limit.
- **Accounts are required to play.** Signed-out visitors see a sign-up screen. They can still view the daily leaderboard and open group invite links. Accounts use just a username and password (no email). Passwords are hashed with PBKDF2-SHA256. There's no password reset. Signing up keeps the stats already on the device, and logging in on another device brings your results across.
- **Friends & challenges:** add friends by username, then challenge one to a game. You both get the same puzzle (one neither of you has played), and the higher score wins. Open the Clubhouse from the hub header (Groups · Friends · Challenges · Profile) to see requests, challenges and achievements.
- **Unlimited play:** endless generated rounds of five of the six games, just for fun, with their own stats (they don't affect streaks or leaderboards):
  - the word game: about 870 everyday words in General mode, about 160 IP/medtech terms in MedTech;
  - Connections: four categories remixed from the whole collection, one per colour;
  - Strands: 20 themes per mode, each with a bigger word pool; every round picks a fresh mix of words that exactly fills the board and builds a new 8×6 layout;
  - the Mini: a new 5×5 lattice crossword each round, filled from about 320 clued words (MedTech rounds always open with an IP/medtech answer);
  - the inventor match: five pairs drawn from 50.

  The clue game stays hand-written (30 per mode), because each puzzle needs five carefully graded clues.
- **Phone-friendly:** boards, grids and keyboards shrink to fit the screen height, so the keyboard is never cut off and nothing scrolls sideways, down to a 320px-wide phone.
- One account per device's progress: if a different person signs in on the same device, the local stats are cleared, and that person's own results load from the server.
- **Daily leaderboard:** one public board for everyone, on the hub and at `#/daily`. It ranks the points each signed-in player scored on that day's daily puzzles (all 12, or one mode). You can also view yesterday's board, and anyone can view it without an account.
- **Groups from before accounts carry over:** when someone signs up or logs in on a device that had joined groups, they're re-joined automatically with the same code, and their scores reappear.
- Groups, friends and challenges need an account. Solo play works without one.

## Run locally

```bash
npm install
npm run dev
```

Accounts, friends and groups work in `npm run dev` too: they use an in-memory store that resets when the dev server restarts.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run build` | Type-checks and builds to `dist/` |
| `npm run verify` | Checks every puzzle in both modes is well-formed and solvable |
| `npm run gen:strands` | Regenerates Strands boards after you add or edit a Strands puzzle |
| `npm run gen:dict` | Rebuilds the bundled word lists |

## Deploy to Cloudflare Workers

The site is deployed as the **`patent-play`** Worker, set up in `wrangler.jsonc`:

- `worker/index.ts` serves the built site from `dist/` and the API at `/api/*` (`server/api.ts`: auth, results, friends, challenges, groups).
- `build.command` runs `npm run build` before every deploy.
- The `GROUPS` KV binding has no `id`, so `wrangler deploy` **creates the KV namespace automatically** on the first deploy and reuses it after that.

**Git integration (Workers Builds):** connect the repo to the Worker and use branch `main` with deploy command `npx wrangler deploy`. A separate build command is optional, because Wrangler already builds. Each push to `main` deploys.

**Manual deploy:** `npx wrangler login`, then `npm run deploy`.

The Workers free plan allows about 1,000 KV writes and 1,000 KV list operations a day. A finished puzzle by a signed-in player uses 1 write, or 2 if it's a daily. The daily leaderboard uses one list call, cached for 30 seconds. A team of a few dozen players fits comfortably. For more, upgrade to Workers Paid ($5/month).

To use a KV namespace you created yourself, add `"id": "<namespace id>"` to the `kv_namespaces` entry in `wrangler.jsonc`. `npm run preview:worker` runs the real Worker locally with a local KV store.

## Adding puzzles

All puzzle content lives in `src/data/`:

- `medtechPuzzles.ts` / `generalPuzzles.ts`: word game, groups game, Strands and mini crossword puzzles
- `inventors.ts`: inventor-matching puzzles
- `clues.ts`: five-clue puzzles and their guess-list decoys

Append an entry, then run `npm run gen:strands` (if you touched Strands) and `npm run verify`. Strands words must total exactly 48 letters including the spangram. Mini clues are keyed by answer, and numbering is computed for you. `scripts/miniSolver.mjs` can suggest valid 5×5 fills around a seed word.
