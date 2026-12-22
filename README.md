# Patently — daily IP & medtech puzzles (plus a General mode)

Seven daily puzzles in two modes, plus player accounts, friends, head-to-head challenges and group leaderboards. Switch modes with the toggle on the hub; each mode has its own stats and streaks.

| Game | MedTech name | General name | Puzzles (MedTech / General) |
| --- | --- | --- | --- |
| 5-letter word guess (6 goes) | **Lodged** | **Guesswork** | 20 / 20 |
| Find four groups of four | **Common Knowledge** | **Common Ground** | 20 / 10 |
| Letter-board theme words + spangram | **Sutures** | **Tangles** | 20 / 20 |
| 5×5 mini crossword | **The Mini Spec** | **Bite-Size** | 20 / 20 |
| Match inventions to their creators | **Brainchild** | **Brainwave** | 20 / 10 |
| Guess the invention from 5 ever-easier clues | **Spec Sleuth** | **Eureka!** | 30 / 30 |
| Put a patent claim's pieces back in order (4 checks) | **Claim Construction** | **Claim to Fame** | 15 / 15 |

- **MedTech mode** (masthead *Patently*) covers IP Australia and the Patents Act 1990, the TGA/ARTG, and Australian medtech (Cochlear, ResMed, CSIRO, spray-on skin…). **General mode** (masthead *Patently Puzzling*) uses everyday words, trivia and household inventions. Text uses Australian English.
- **Claim Construction:** the pieces are a preamble, “comprising:”, then the features. Every feature is introduced with “a/an” before it's referred to with “the”, so there's only one right order. Correct lines lock green after each check, and you have 4 checks. Scoring is (5 − checks) × 15 points.
- **No limits:** each game has one **daily puzzle**, brand new each day (see "New AI puzzles every night" below). **∞ Play more** (on the hub card and after a game) opens the next archive puzzle you haven't played. Once you've played them all, it starts endless generated rounds. The **Practice & Archive** drawer lists every puzzle, plus a “New unlimited round” button. The hub card shows how many you've played in total.
- Stats, streaks and in-progress boards are saved in `localStorage` per mode and synced to your account. Streaks count daily puzzles only.
- **Groups:** start a group to get a 6-character code. Friends join with the code (or an invite link). Every daily puzzle a member finishes scores points on a shared leaderboard (practice rounds don’t). There's no time limit.
- **Accounts are required to play.** Signed-out visitors see a sign-up screen. They can still view the daily leaderboard and open group invite links. Accounts use just a username and password (no email). Passwords are hashed with PBKDF2-SHA256. There's no password reset. Signing up keeps the stats already on the device, and logging in on another device brings your results across.
- **Friends & challenges:** add friends by username, then challenge one to a game. You both get the same puzzle (one neither of you has played), and the higher score wins. Open the Clubhouse from the hub header (Groups · Friends · Challenges · Profile) to see requests, challenges and achievements.
- **Unlimited rounds:** endless generated rounds of all seven games in both modes, just for fun, with their own stats (they don't affect streaks or leaderboards). MedTech banks:
  - Lodged: about 170 IP/medtech terms;
  - Common Knowledge: four categories remixed from all 80 groups, one per colour;
  - Sutures: 20 themes, each with a bigger word pool; every round picks a fresh mix of words that exactly fills the board and builds a new 8×6 layout;
  - The Mini Spec: a new 5×5 lattice crossword each round, filled from about 390 clued words (the top row is always an IP/medtech answer);
  - Brainchild: five pairs drawn from 100;
  - Spec Sleuth: the 30 hand-written puzzles plus about 60 clue sets built from the Brainchild pairs (88 in all) (place, fun fact, inventor, description, then the answer's letter pattern). New rounds skip answers you've seen recently.
  - Claim Construction: the 15 claims, reshuffled each round, skipping ones you've seen recently.
  - General mode does the same from its own word list, groups, themes, everyday crossword words, inventors and clues.
- **Phone-friendly:** boards, grids and keyboards shrink to fit the screen height, so the keyboard is never cut off and nothing scrolls sideways, down to a 320px-wide phone.
- One account per device's progress: if a different person signs in on the same device, the local stats are cleared, and that person's own results load from the server.
- **Daily leaderboard:** one public board for everyone, on the hub and at `#/daily`. It ranks the points each signed-in player scored on that day's daily puzzles (seven games × two modes, about 780 points at most). You can filter it to one mode. You can also view yesterday's board, and anyone can view it without an account.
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
| `npm run verify` | Checks every puzzle and the unlimited banks is well-formed and solvable |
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

## General mode has no patent content

General mode is for everyone, so it avoids patents and legal terms. Claim to Fame puzzles are stored in claim form (so one checker covers both modes), but General mode shows them in everyday wording: "made up of:" instead of "comprising:" and "where…" instead of "wherein…". The nightly AI is told to leave patents out of General puzzles, and any General puzzle that mentions patents, trade marks or IP is thrown away.

## Admin panel

Clubhouse → profile → **Admin** (or `#/admin`) opens a vault keypad. Enter the 6-digit PIN to see:
- every player's name, daily points, when they were last on, today's dailies, solved/played, friends, groups and join date, with search and sorting (hidden players are marked)
- totals: players, on today, on this week, new this week, dailies played today
- the AI puzzle run (last run, puzzles for today and tomorrow)
- all feedback, which you can delete

**Set the PIN** as a Cloudflare secret named `ADMIN_PIN` (Worker → Settings → Variables and Secrets → Add → type *Secret*), then deploy. The PIN is never in the code (this repository is public), and the server checks it. Five wrong tries locks that device out for 15 minutes, and 30 wrong tries from anywhere locks the vault for an hour. An unlock lasts 2 hours or until the tab is closed.

## Tips

Signed-in players occasionally see a small card on the home page: one saying they can add friends, and one saying they can send feedback. Tips start after 2 days, appear at most once a week, take turns, show each one at most twice, and stop for good once the player uses the feature or taps "Don't show this again". The timings are in `src/lib/tips.ts`.

## Giving up

Stuck? Tap the 🏳️ flag at the top of any puzzle. After a quick “Give up?” check you see the answer, and the puzzle counts as a loss (0 points, and a daily ends that game’s streak).

## Streaks, ranks, races and group chat

- **Daily streak 🔥:** the home page counts days in a row with at least one daily played, with badges at 3, 7, 30 and 100 days. Every 7 days in a row earns a **streak freeze** 🧊 (up to 2), which saves the streak if you miss a day.
- **Monthly ranks:** 🥉 Bronze, 🥈 Silver (200+ daily points in a month), 🥇 Gold (650+), 💎 Diamond (1350+), 🌟 Master (2250+), 🔮 Grandmaster (3600+), 🏆 Legend (5400+). They're set for a casual player now that each game has three dailies a day: a few dailies on work breaks reaches Master or Grandmaster in a month. When a new month starts you drop one rank (Legend → Grandmaster, Diamond → Gold), then climb again with that month's points. Ranks show on your profile, friends list and group leaderboards (`src/lib/rank.ts`).
- **Live races ⏱️:** challenge a friend and pick *Live race*. You both open the race, press *I'm ready*, and a 5-second countdown starts the same brand-new puzzle for both. The server times each player. Fastest solve wins, and each mistake adds 10 seconds. Races are practice and don't affect leaderboards.
- **Group chat:** members can chat under the group leaderboard (last 100 messages, up to 30 per person per day). You can delete your own messages, and the host can delete any. Messages from other players can take a few seconds to appear.
- **Weekly champion 👑:** the member with the most daily points last week (Monday–Sunday, Sydney time) gets a crown on the group leaderboard.
- **More achievements:** streak milestones, Saved by the Ice, Perfect Week, No Help Needed, Giant Slayer, race wins, Gold and Diamond ranks, Crowned and Chatterbox.
- **Tangles / Sutures spangram hint:** find 3 theme words and the spangram's first and last letters are circled in gold (free).
- **KV writes:** chat messages and races each use KV writes, so a very chatty group uses more of the free plan's ~1,000 writes a day.
- `npm run test:social` tests ranks, the weekly champion, chat rules and race timing offline.

## Leaderboard privacy

Players choose whether their scores are shown: Clubhouse → profile → **Show me on leaderboards**. Turning it off straight away removes them from the public daily leaderboard (earlier days too), hides their scores on group leaderboards (they stay in the member list), and shows "Scores hidden" on friends' lists. They also drop out of the **Find players** list. They still see their own scores everywhere, and challenge results between two players still show. Turning it back on restores everything.

## Finding friends

The Friends tab has a **Find players** list of everyone with an account (except hidden players), with search and a one-tap **Add** button. You need to be signed in to see it.

## Feedback

Players can send feedback (idea, bug, puzzle problem or other) from the home page footer, their profile, or "Something wrong with this puzzle?" after finishing a game. Each player can send up to 10 a day. To read it, open `#/feedback-inbox` on your site (for example `https://<your-site>/#/feedback-inbox`) and enter your `ADMIN_TOKEN`. Feedback is kept for a year, and you can delete messages there.

## Difficulty

Every game has **three dailies a day: Easy, Medium and Hard**, each a different puzzle, and each one scores, so playing all three earns more points (Easy 50%, Medium 75%, Hard 100% of a puzzle's points). Each game card on the home page has a button for each, and after finishing a daily the results screen offers the others. A game's 🔥 streak counts days with at least one daily won.

- **Hard** is last night's main AI puzzle (or, if there isn't one, a round generated for today or the archive rotation). It's the same daily as before levels had their own puzzles.
- **Medium** and **Easy** are the AI's second and third puzzles for the day, or rounds generated just for today (ids ending `-m` and `-e`).

**The puzzles themselves match the level**, not just the amount of help:

- **AI puzzles:** each night the AI writes one puzzle per level for every game, with guidance for each. For example, Easy word games use very common words, Easy Common Knowledge has plain categories with no red herrings, Easy claims have 3 features, and Hard ones are trickier. Each goes in its level's daily slot.
- **Built-in clue and inventor-matching puzzles** are graded by hand by how well known the answers are (`src/lib/levels.ts`).
- **Generated and practice rounds** pick content by level:
  - Lodged/Guesswork: Easy words use the most common letters, Hard words the rarest or repeated ones.
  - Common Knowledge/Common Ground: Easy rounds use only yellow and green groups, Medium tops out at blue, Hard has one of each colour.
  - Sutures/Tangles: Easy themes have the shortest words.
  - Claim Construction/Claim to Fame: Easy claims have the fewest parts.
  - Mini (MedTech mode): Easy grids use everyday words only.
- **The Hard daily's built-in fallback** skips puzzles graded Easy.

The level picker on the home page sets the level for practice rounds (“Play more”), and practice serves built-in and generated puzzles at that level. The level only changes how much help you get, and it's saved on each board when you start it. Hard is the original rules.

| Game | Easy | Medium | Hard |
| --- | --- | --- | --- |
| Lodged / Guesswork | 8 guesses | 7 guesses | 6 guesses |
| Common Knowledge / Common Ground | 6 mistakes | 5 mistakes | 4 mistakes |
| Brainchild / Brainwave | 6 mistakes | 5 mistakes | 4 mistakes |
| Sutures / Tangles | hint every word | hint every 2 words | hint every 3 words |
| The Mini Spec / Bite-Size | Check and Reveal free | Check free | both cost the bonus |
| Spec Sleuth / Eureka! | 2 extra tries on the last clue | 1 extra try | none |
| Claim Construction / Claim to Fame | 6 checks | 5 checks | 4 checks |
| **Points** | 50% | 75% | 100% |

Scores already recorded keep their full points.

## New AI puzzles every night, and a fresh daily

Every night the Worker asks an AI (**Gemini** if you've added a key, otherwise **Cloudflare Workers AI**) for 3 new puzzles (one Easy, one Medium, one Hard) for **every game in both modes**, 42 in all, for the next day. MedTech is done at about 11:07 pm Sydney time (12:07 UTC) and General at about 11:37 pm (12:37 UTC): one mode per run keeps each run under the free plan's limit of 50 outgoing requests. Each run saves a short report (`lastRun` in the AI puzzle list, also shown in the admin panel) saying how many puzzles each game got and why any were turned down. Lodged/Guesswork gets a word and a fact. Sutures/Tangles gets a theme and words, and the app lays out the board. The Mini gets clued words, and the app fills the grid. The other four get complete puzzles. Each one is checked with the same rules as the hand-written puzzles (real words, boards that fill, a working claim chain and so on), repeats are thrown away, and the rest are saved in KV (`ai:pool`, newest 30 per game and mode).

- **The first AI puzzle of each day is that game's daily**, so nobody can have seen it in practice. If a night's run didn't make one, Lodged, Sutures and the Mini use a round generated just for that date, and the other games fall back to the archive rotation.
- **Only dailies count.** You get one daily per game per mode per day, and only those score on the daily, group and friend leaderboards. Archive puzzles, "Play more" rounds, extra AI puzzles and challenges are practice (challenges still compare points between the two players).
- "Play more" serves the extra AI puzzles (marked **✨ Fresh AI puzzle**) and past dailies, never today's or tomorrow's daily.
- **Gemini (optional, smarter):** add a secret named `GEMINI_API_KEY` holding a key from Google AI Studio (aistudio.google.com → Get API key). Gemini then writes the puzzles, and Workers AI is only the backup if Gemini fails (quota, outage). The default model is `gemini-flash-latest`; set a `GEMINI_MODEL` variable to pick another. On Google's free tier, Google may use the prompts to improve its products. These are only public puzzle prompts.
- **No API key needed for the Cloudflare AI.** Workers AI is built into Cloudflare. The `"ai": { "binding": "AI" }` line in `wrangler.jsonc` connects it, and the `"triggers"` line sets the schedule. Both take effect on the next deploy.
- **Free:** the free plan includes a daily Workers AI allowance (10,000 "neurons"). Requests go three at a time to stay inside free per-minute limits. If it runs out, the run just stops, and the site keeps working with the puzzles it already has.
- **Busy days:** if Gemini is busy (errors 429/503), each request is retried twice, then tried on `gemini-flash-lite-latest`, and only then on Workers AI.
- **Model:** Workers AI tries a list of current models (`WORKERS_AI_MODELS` in `server/aiGen.ts`) and skips any Cloudflare has retired, so a retirement like the one on 20 Nov 2026 doesn't break the backup. To try a different model first, add a variable `AI_MODEL` (Worker → Settings → Variables and Secrets). `AI_PER_GAME` (1–6, default 2) changes how many puzzles it asks for per game.
- **Make a batch now (optional):** add a secret named `ADMIN_TOKEN` with any long random password (`npx wrangler secret put ADMIN_TOKEN`, or Worker → Settings → Variables and Secrets → Add → type *Secret*). Then run:
  `curl -X POST https://<your-worker-url>/api/ai-puzzles/run -H "Authorization: Bearer <your token>"`
  It replies with which AI was used, how many puzzles were added and rejected, and any Gemini errors.
- **Check it ran:** Worker → Logs shows an `AI puzzles` line after each night. You can see the stored puzzles at `/api/ai-puzzles`.
- AI can get facts wrong. The checks catch broken puzzles, not false trivia, which is why these are labelled as AI-made.
- `npm run test:ai` tests the generator offline with a fake model.

## Adding puzzles

All puzzle content lives in `src/data/`:

- `medtechPuzzles.ts` / `generalPuzzles.ts`: word game, groups game, Strands and mini crossword puzzles for each mode
- `inventors.ts`: inventor-matching puzzles (both modes)
- `clues.ts`: five-clue puzzles and their guess-list decoys (both modes)
- `claims.ts`: claim-ordering puzzles (both modes). Each feature after the first must refer back (“the X”) to something an earlier piece introduced (“a/an X”); `npm run verify` checks this.

Append an entry, then run `npm run gen:strands` (if you touched Strands) and `npm run verify`. Strands words must total exactly 48 letters including the spangram. Mini clues are keyed by answer, and numbering is computed for you. `scripts/miniSolver.mjs` can suggest valid 5×5 fills around a seed word.
