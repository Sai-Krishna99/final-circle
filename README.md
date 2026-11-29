# Final Circle

Final Circle is a daily battle royale for Reddit, played in five quick rounds. Every day a new island is posted. You land, make three moves and walk to the last square, one tap at a time, against 23 opponents: the recorded runs of redditors who played that island before you, with clearly labelled house players in any seat not yet filled.

It is a Devvit Web app, built for Reddit's Game of the Day hackathon. App page: https://developers.reddit.com/apps/final-circle

## How a run goes

The island is a 7 by 7 map with one marked last square. A run is five rounds, and everyone picks at the same moment in each:

1. **Landing.** Pick any square.
2. **Moves 1, 2 and 3.** Move one square in any direction, or stay.
3. **Last square.** Everyone still standing walks to it.

Between rounds the storm closes in around the last square, and squares it covers are lost. Gear lies on the ground from the start, and a supply crate lands on each of the three moves. The map always shows this move's crate and the next one, so you know where the crowd will want to be.

### What happens on a shared square

This is the whole game, so it is worth stating exactly:

- Gear is compared **before** anyone picks anything up.
- The player with the most gear takes everything on the square, crate included. Players level on the most gear split it, each share rounded up.
- Everyone on the square with less gear loses a heart. You start with two. With none left you are out.

A crate cannot save you from a stronger player who walks onto the same square. The skill is reading where the crowd will go: take the quiet square with a little gear, or contest the crate.

Places go by how far you got, then gear, then hearts.

### After the run

The result screen says where you placed and why in one sentence, and names one thing to try next time (for example, the biggest crate you missed, how far away it was and who took it). A small map shows your route, the route of the player who won your match, and where everyone landed. Below it is the island's leaderboard.

One run per island is official. After it you can play the island again for practice; practice runs never reach the leaderboard.

## What other redditors add

- **Opponents are real runs.** When you finish, the squares you chose are saved as a route. Later players on the same island can meet you, under your username, as one of their 23 opponents; each lobby is drawn from the most recent routes. A recorded opponent replays its squares, and plays on like a house player if it outlives its recording. Until enough people have played, the rest of the lobby is house players, always labelled "House".
- **Leaderboard.** Each island has one, ordered by place, gear, hearts and then earlier finish.
- **Results as comments.** One tap posts your result as a comment, written by the game from the run itself, as a reply to a pinned results thread on the island's post. The text never names a square, so it spoils nothing.
- **Winner flair.** When a day closes, its winner gets the flair "Island N winner", and the next island's start card names them.
- **Streaks.** Consecutive days played are counted and shown.

## What changes every day

- A new island: its name, its ground gear, its last square and where its crates will land all come from the date.
- A twist, on a six-day rotation:

| Twist | What changes |
|---|---|
| Standard island | Nothing. |
| Rich island | More gear on the ground than usual. |
| Heavy drop | The last crate is worth 8. |
| Three hearts | Everyone starts with three hearts. |
| Fog bank | You can see how many players are on a square, not their gear. |
| Double drop | Two crates of 3 land on Move 2, and the last crate is worth 6. |

- A scheduled job posts the day's island just after 00:00 UTC. A moderator can also post it from the subreddit menu.

An old post is never a dead end. It keeps its own island for good, and anyone who has not played it still gets their official run, marked as late on the leaderboard. Its result screen links to today's island.

## Fair play

- The server decides every outcome. The browser draws the map and sends taps.
- Each island is built from keyed hashes of the date with a secret held by the installation, so tomorrow's island cannot be worked out from the client. The crates use a separate key from the visible ground, so the ground does not give them away.
- Your lobby is fixed when your run starts and stored with it. Reloading resumes the same run with the same result.
- The browser is never sent an opponent's future moves. The only route it receives besides your own is the winner of your own match, after the match is over.
- An island's rules are pinned the first time it is opened, so later tuning never changes a result.

## Playing comfortably

- Works in light and dark, at phone width first, with no scrolling inside the post.
- Coaching lines appear during your first official run only. A "How it works" sheet is one tap away during a run and on the result, and never required.
- Sound is off until you turn it on with the speaker button, during a run or on the result. All sounds are synthesised; nothing is downloaded.
- Every square is described in words for screen readers, controls have a visible keyboard focus, and motion is switched off for people who ask their device to reduce it.

## How it is built

- **Devvit Web**: a React 19 client in the post, a Hono server, Redis for storage, the scheduler for the daily job. TypeScript in strict mode throughout.
- `src/shared/engine`: the rules as pure functions (build an island, list legal moves, resolve a round, compute standings, house players, a simulator used to balance twists). No platform code.
- `src/server`: the game service (runs, lobbies, results, daily content) behind a storage interface with two implementations, Redis and in-memory, that pass the same contract tests. Every Reddit call is passed in, so the rules around comments, flair and posts are tested without Reddit.
- `src/client`: everything that decides what is drawn or said is a pure function (map model, pin movement, wording, sound cues). The components only lay those values out.
- More than 450 tests (Vitest), written first.

## Running it

Requires Node 24.

```bash
npm install
```

```bash
npm test
```

A local preview serves the real client against the real game service with in-memory storage. http://localhost:5180/ shows the game screen and the start card side by side at several phone sizes:

```bash
npm run preview
```

Set `PREVIEW_DONE=1` to open on the result screen of a finished run, and `PREVIEW_OLD=1` to view yesterday's island.

To play it on Reddit, log in with `npx devvit login` and start a playtest, which uploads the app privately to a test subreddit. `devvit.json` names this project's own app and test subreddit, so change `name` and `dev.subreddit` there to run a copy of your own:

```bash
npm run dev
```

## Repository layout

| Path | What it holds |
|---|---|
| `src/shared` | Rules engine, the types the browser and server exchange, twist wording |
| `src/server` | Game service, storage, daily posts, routes, the Devvit glue |
| `src/client` | Start card, game screen, result screen, styles |
| `tools` | Local preview server, the script that draws the listing icon |
| `assets` | The listing icon |
| `docs/superpowers` | The design and the implementation plans |
| `spike` | Early throwaway prototypes used to test the idea before any of this was built |

## License

MIT. See [LICENSE](LICENSE).
