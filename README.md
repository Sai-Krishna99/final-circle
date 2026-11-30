# Final Circle

Final Circle is a daily battle royale for Reddit, played in five quick rounds. Every day a new island is posted. You land, make three moves and walk to the last square, one tap at a time, against 23 opponents: the recorded runs of redditors who played that island before you, with clearly labelled house players in any seat not yet filled.

Play today's island at https://www.reddit.com/r/FinalCircleGame

A Devvit Web app, built for Reddit's Game of the Day hackathon. App page: https://developers.reddit.com/apps/final-circle

## How to play

The island is a 7 by 7 map with one marked last square. A run is five rounds, and everyone picks at the same moment:

1. **Landing.** Pick any square.
2. **Moves 1, 2 and 3.** Move one square in any direction, or stay.
3. **Last square.** Everyone still standing walks to it.

Between rounds the storm closes in, and squares it covers can no longer be entered. Gear lies on the ground from the start, and a supply crate lands on each of the three moves. The map shows this move's crate and the next one, so you know where the crowd will want to be.

### What happens on a shared square

- Gear is compared **before** anyone picks anything up.
- The player with the most gear takes everything on the square, crate included. Players level on the most gear split it, each share rounded up.
- Everyone on the square with less gear loses a heart. You start with two. With none left you are out.

The skill is reading the crowd: take the quiet square, or contest the crate. Places go by how far you got, then gear, then hearts.

### After the run

The result says where you placed and why in one sentence, and names one thing to try next time. A small map shows your route, the route of the player who won your match, and where everyone landed. Below it is the island's leaderboard.

One run per island is official. After it you can play again for practice, which never reaches the leaderboard.

## What other redditors add

- **Opponents are real runs.** When you finish, the squares you chose are saved. Later players on the same island can meet you, under your username, as an opponent. Until enough people have played, the rest of the lobby is house players, always labelled "House".
- **Leaderboard.** One per island, ordered by place, gear, hearts, then earlier finish.
- **Results as comments.** One tap posts your result as a reply to a pinned results thread on the island's post. The game writes it, and it never names a square, so it spoils nothing.
- **Winner flair.** When a day closes, its winner gets the flair "Island N winner", and the next island's start card names them.
- **Streaks.** Consecutive days played are counted.

## What changes every day

A new island, built from the date: its name, ground gear, last square and crates. And a twist, on a six-day rotation:

| Twist | What changes |
|---|---|
| Standard island | Nothing. |
| Rich island | More gear on the ground than usual. |
| Heavy drop | The last crate is worth 8. |
| Three hearts | Everyone starts with three hearts. |
| Fog bank | You can see how many players are on a square, not their gear. |
| Double drop | Two crates of 3 land on Move 2, and the last crate is worth 6. |

The day's island is posted automatically just after 00:00 UTC; a moderator can also post it from the subreddit menu. An old post is never a dead end: it keeps its own island, anyone who has not played it still gets their official run (marked as late), and its result links to today's island.

## Fair play

- The server decides every outcome. The browser draws the map and sends taps.
- Each island comes from the date and a secret kept on the server, so tomorrow's island cannot be worked out from the browser.
- Your lobby is fixed when your run starts, and reloading resumes the same run.
- The browser is never sent an opponent's future moves.

## Playing comfortably

- Works in light and dark, phone first, with no scrolling in the feed.
- Coaching appears on your first official run. "How it works" is one tap away during a run and on the result.
- Sound is off until you turn it on. All sounds are synthesised; nothing is downloaded.
- Squares are described in words for screen readers, controls show keyboard focus, and motion respects the device's reduce-motion setting.

## Your data

The game stores your username and user ID, the squares you chose, your result and your streak, in Reddit's own storage for apps. Nothing is sent anywhere else. Everything about your runs on an island is deleted automatically no later than 30 days after you play, so an island's leaderboard lasts about a month.

The full text is in the game under "How it works", and here: [privacy policy](PRIVACY.md), [terms](TERMS.md). "Report a problem", in the same place, messages the subreddit's moderators.

## How it is built

Devvit Web in strict TypeScript: a React client in the post, a Hono server, Redis, and the scheduler for the daily job. The rules are pure functions in `src/shared/engine`, and every Reddit call is passed in, so the game is tested without Reddit. There are more than 480 tests, written first.

## Running it

Requires Node 24.

```bash
npm install
```

```bash
npm test
```

A local preview runs the real client and game service with in-memory storage, at http://localhost:5180/:

```bash
npm run preview
```

To play it on Reddit, log in with `npx devvit login` and start a playtest. Change `name` and `dev.subreddit` in `devvit.json` first to run a copy of your own:

```bash
npm run dev
```

## License

MIT. See [LICENSE](LICENSE).
