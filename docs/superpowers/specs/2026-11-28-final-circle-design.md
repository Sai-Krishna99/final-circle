# Final Circle: design

Date: 2026-11-28
Status: approved by the owner on 2026-11-28, with one change: the schedule is an order of work, not a calendar (section 13)
Working title: "Final Circle" (the name is not final)

## 1. Intent

An entry for Reddit's Game of the Day hackathon that is good enough to win, not a demo.

Final Circle is a daily battle royale you finish in under a minute. A new island appears each day. You land, make three moves and walk to the last square, one tap at a time, and you see the result of every tap straight away. Your opponents are other redditors: the routes of everyone who played today's island before you.

Why this shape:

- The last three top-prize winners were a familiar genre with one twist, where what players do becomes the content for everyone else. Here every finished run becomes an opponent in later runs.
- None of the past winners came from competitive match genres, so the ground is open.
- A result is something to compare and argue about, which is what makes a post feel like Reddit.

## 2. Hackathon facts that shape the design

- Submission deadline: Tuesday December 8, 2026, 6:00pm Pacific. Aim to submit by noon that day.
- Must be a new daily game built on Devvit Web (Reddit interactive posts).
- Deliverables: app listing link (`developers.reddit.com/apps/{name}`), a demo post in a public subreddit with fewer than 200 members, a detailed `README.md` in the app root, a text description. Optional: a video under one minute, a public repo.
- Do not publish the app. Upload and playtest only.
- Judging, equal weight, tie-break in this order: Delightful UX, Polish, Reddit-y, Daily Content.
- Judges score from the demo post and may not play deeply. The first thirty seconds matter most.
- Reddit has said it does not want: AI-looking interfaces, on-the-nose Reddit theming, clones, trivia, simple platformers, space shooters, collaborative storytelling.

## 3. Goals, non-goals, anti-goals

### Goals

1. A first-time player understands the game by playing it, with no rules screen to read first.
2. One run takes under a minute and every tap has a visible consequence.
3. Each day is recognisably different from the day before.
4. The post gives people a reason to comment and to come back tomorrow.
5. It looks hand-made and has one clear visual identity.
6. It works in a subreddit with almost no players, because that is where judges will see it.

### Non-goals

- Real-time multiplayer. Nobody needs to be online at the same time.
- Accounts, payments, external servers or AI services. Everything runs on Devvit.
- Deep strategy for expert players. Legibility comes first.
- More than one island size or game mode at launch.

### Anti-goals (these would make it a failure even if it works)

- A player finishes a run and cannot say why they placed where they did.
- The outcome is decided by the landing and later taps do not matter.
- The interface looks like a generic generated dashboard.
- Mocked data presented as real. House players must be labelled as house players.

## 4. What was decided, and by whom

Decided by the project owner:

- Concept: a battle royale you plan, played against other redditors (chosen 2026-11-22, confirmed 2026-11-28).
- Everything runs on Reddit's platform. No outside hosting.
- Aim to win with a working product. No mocked features.
- One move at a time, with a reveal after each move (2026-11-28). This replaced "plan every move up front, then watch", which the owner played twice and could not follow without an explanation.

Calls made by the designer (the owner has not reviewed these individually):

- Every rule and number in section 5.
- Supply crates, and ties splitting the gear.
- Opponents as recorded routes plus labelled house players (section 6).
- One official run per player per day.
- The visual direction (section 10).
- Posts stay tied to their island and stay playable after their day (section 7).
- Ties inside a run share a place, with no hidden tie-break.
- Practice runs after the official run, as a "should ship".
- Two subreddits: the private development one that the tooling creates, and a public one for the demo.
- The scope tiers (section 12) and the order of work (section 13).
- TypeScript throughout, because Devvit requires it. The owner prefers Python, which stays available for offline tooling only.

## 5. Rules

All numbers are tunable configuration, not constants in code.

### Setup

- The island is a 7×7 grid of squares.
- One square in the inner 3×3 is the last square. It is marked from the start.
- 24 players take part in each run: you and 23 opponents.
- Each player has 2 hearts and 0 gear.
- Each square holds 0, 1 or 2 gear on the ground (30% / 45% / 25%). The last square holds none.

### Rounds

A run has five rounds: Landing, Move 1, Move 2, Move 3, Last square.

- Landing: pick any square.
- Each move: go to one of the 8 neighbouring squares, or stay.
- The island shrinks. On Move 1, 2 and 3 you must end within 3, 2 and 1 squares of the last square (counting diagonals as one). The Last square round is automatic: everyone still standing goes there.
- Squares outside the current zone cannot be chosen, so nobody is ever lost to the storm.

### Crates

- A supply crate lands on Move 1 (+3 gear), Move 2 (+4) and Move 3 (+5).
- Each crate lands on the outer ring of that move's zone, at least 3 squares from the previous crate where the map allows.
- You can always see the crate for the move you are about to make and the one after it.
- A crate is just gear added to that square as the round begins. If nobody takes it, it stays.

### What happens on a square

Everyone chooses at once. Then each square is settled using the gear players held before the round:

- **Alone:** you take all the gear on the square.
- **Shared, one player has the most gear:** that player takes all the gear on the square. Everyone with less loses a heart.
- **Shared, tied for the most gear:** the tied players split the gear on the square, each share rounded up, and the square is emptied. None of the tied players loses a heart. Everyone with less loses a heart.
- A player with no hearts left is out from that round.

### Ending and standings

- On the last square the same rule applies. There is no gear there, so it only decides who is hit.
- Standings are ordered by: how far you got (still standing beats out, later out beats earlier out), then gear, then hearts left.
- Players level on all three share the place. There is no hidden tie-break inside a run, so a run can end "joint 1st".
- The winner is whoever is first in the standings, alone or jointly.

The playtest page breaks these ties in a random order. The product must not.

### What the player can see between moves

- Gear on the ground and the two visible crates.
- For every occupied square: how many players are there and the highest gear among them. A square with someone stronger than you is marked.
- Their own gear and hearts, and how many players are still standing.
- They cannot see where anyone will move next.

### Evidence so far

From bot simulations of these rules (the bots' judgement is the designer's guess at how people play):

- Standing after each round: 24, 24, 23, 19, 12.
- About 3% of players finish with no gear. Under the earlier "ties get nothing" rule it was 62%.
- The player who leads on gear after Move 2 goes on to win 45% of the time, so the last crate often changes the winner. Without crates it was 96%.
- A bot that thinks about each move wins 4.8% of runs. One that moves at random after landing wins 1.0%. Chance is 4.2%.

One person has played it. Fun with real players is unproven and is the main product risk.

## 6. Opponents

### Recorded routes

- When a player finishes a run, their four choices (landing and three moves) are saved as a route.
- A later player's 23 opponents are drawn from the routes saved for today's island.
- A recorded opponent repeats its saved squares round by round. It does not react to the new player.
- If a recorded opponent is still standing after its saved route ends (because the original player went out early), it follows the house player logic for the remaining rounds.
- Opponents show the real username of the player who recorded the route.

### House players

- When fewer than 23 routes exist, the rest of the lobby is filled with house players.
- House players choose each move from what is visible on the board, with a few different temperaments.
- House players are always labelled as house players, by name and in the interface. They never carry a real-looking username.

### Fixing the lobby

- The lobby (which routes, which house players and their random seed) is chosen when the run starts and saved with it.
- A run can be resumed after a reload and gives the same result. It cannot be re-rolled.
- The server never sends a client any opponent's future moves.

### One run a day

- Each player gets one official run per island. It counts for the leaderboard and becomes a route.
- After finishing, the player sees their result, the leaderboard and where everyone landed.
- Practice runs (should ship): after the official run, the player can replay the island against a freshly drawn lobby. Practice runs are marked as practice, never reach the leaderboard and never become routes.

## 7. Daily content

- Each day's island comes from seeds derived from the date and a secret held by the app, using a keyed hash (HMAC), so future islands cannot be predicted from the client.
- One seed decides the last square and the ground gear, which players can see. A second, independent seed decides the crate squares, so the visible ground cannot be used to work out where later crates will land.
- Each island has a generated name, used in the post title.
- Each day has one twist drawn from a small set. A twist is a change to the configuration, not new code. Launch with at least five, for example:
  - Rich island: more gear on the ground.
  - Heavy drop: the last crate is worth +8.
  - Three hearts.
  - Double drop: two crates land on Move 2.
  - Fog: you see how many players are on a square, but not their gear.
- Twists must not change the core rule for what happens on a square.
- A scheduled job creates the day's post. A moderator menu action does the same by hand as a fallback.
- Days roll over at a fixed UTC time (designer's call: 00:00 UTC).

### What happens to a post after its day

Judges will open the demo post days after it was made, so an old post must never be a dead end.

- Each post is tied to its own island for good. Opening a post always shows that post's island, not today's.
- An island stays playable forever. A player who has not played it gets their one official run whenever they arrive.
- When the day closes, the top of that island's leaderboard is recorded as the day's winner. That record, the flair and "yesterday's winner" do not change afterwards.
- Runs finished after the close still become routes and still appear on that island's leaderboard, marked as late.
- A run belongs to its island, not to the clock. A run started before the rollover can be finished after it, and an abandoned run can be resumed at any time.
- The result screen of an older island links to today's post.

## 8. The player's path

1. **In the feed (inline post):** a start card with the island name, today's twist, how many redditors have played, yesterday's winner and a Play button. No scrolling inside the post.
2. **Landing (expanded view):** the island with gear numbers and the first crate marked. One line of coaching: tap a square to land. A button names the action ("Land on C4").
3. **After each tap:** the board updates to show where everyone is. A card says what happened on your square, listing who was there, their gear and the outcome for each. One line reports the crate. The next move's legal squares are ringed.
4. **Last square:** one tap, then the result.
5. **Result card:** placement out of 24, gear, hearts, one sentence on why, and one thing to try next time. The board shows your route, with switches for where everyone landed and the winner's route.
6. **After the result:** today's leaderboard, a button to post your result as a comment, your streak, and when the next island arrives.

Coaching lines appear on a player's first run only. A "How it works" screen is available but never required.

## 9. The Reddit layer

Must have:

- Real usernames as opponents and on the leaderboard.
- Daily leaderboard: placement, then gear, then hearts, then earlier finish. Earlier finish only orders runs against each other on the leaderboard; it plays no part inside a run.
- Yesterday's winner on the start card.

Should have:

- Post your result as a comment. The text is generated from the run, with no free typing, so nothing needs moderation. On builds Reddit has not approved, comments made on a user's behalf may be posted by the app account; the text must read correctly either way.
- A streak of consecutive days played.
- Flair for yesterday's winner.
- "Where everyone landed" for the day, shown only after you have played.

Stretch:

- A nightly final: at day close, every route from the day is resolved together in one match and the replay is posted.
- Weekend squads using flair.

## 10. Visual direction (designer's call)

The identity is a field survey map: the island drawn as contour bands, the storm as hatching that advances each move, condensed lettering, amber for gear and one warm colour for the player. Players are pins, crates are parachutes. Icons and island art are drawn for this game, not taken from a stock set.

- Motion carries the reveal: pins move to their squares, a clash pulses, a crate drops, the hatching advances.
- Sound is optional and off until the player turns it on.
- Works in light and dark. Works at phone width first.
- All assets are bundled with the app, because the client cannot load anything from outside hosts.

The playtest page shows the layout and information design, not the finished look.

## 11. How it is built

### Platform

- Devvit Web: a client that runs in the post, a serverless Node server and `devvit.json`.
- Redis for storage, the scheduler for daily jobs, the Reddit API for usernames, posts, comments and flair.
- Limits to respect: 30 seconds per request, no external hosts from the client, Redis without sets, lists or key scanning (use strings, hashes and sorted sets).
- Requires Node 24.18 or newer. The owner's machine has Node 22.

Nothing here has been run on Devvit yet. The first build task is a scaffold that proves a post can be created, opened, and can read and write Redis on a test subreddit.

### Parts

- **Shared rules engine (`src/shared`):** pure TypeScript with no platform dependencies. Builds an island from a seed and configuration, lists legal moves, resolves a round, computes standings, and holds the house player logic. Deterministic: the same seed and choices always give the same result. This is the part to write test-first.
- **Server (`src/server`):** owns every run. It picks the lobby, checks each move is legal, resolves the round with the engine, saves the run and returns what the player is allowed to see.
- **Client (`src/client`):** draws the board and cards and sends taps. It never decides an outcome.

### Server interface (shape, not final names)

- Get today: island data for drawing, the player's run if one exists, counts, yesterday's winner.
- Make a move: takes one square. Rejects it if the run is finished, the square is illegal or it is not that round. Returns the resolved round.
- Get results: the player's result, the leaderboard, landing counts.
- Post result comment.
- Scheduled: create today's post; close yesterday (winner, flair).
- Moderator menu: create today's post now.

### Stored data (shape, not final keys)

Everything about an island is keyed by the island (its date), and each post records which island it shows.

- Per post: its island.
- Per island: the seed and twist, and the recorded day's winner once closed.
- Per island and player: the official run (lobby, choices so far, status).
- Per island: finished routes with username and result, readable in finish order for sampling.
- Per island: leaderboard as a sorted set.
- Per island: landing counts per square.
- Per player: streak, last day played.

A route is four squares and a result is a few numbers, so storage is far below the limits.

### Left to the builder

- Client framework and rendering approach (the Devvit template in use will suggest one).
- Exact route names, key names and file layout.
- How house player temperaments are tuned, within "plausible and beatable".
- Animation and sound implementation.

## 12. Scope

### Must ship

- Daily post creation, by schedule and by hand.
- A full run, one move at a time, against routes and house players.
- One official run per island, with resume after reload.
- Older posts stay playable (section 7).
- First-run coaching.
- Result card and daily leaderboard.
- At least five twists.
- The visual identity, with motion, on phone and desktop, light and dark.
- README in the app root, demo subreddit and post, app listing.

### Should ship

- Practice runs, result comment, streak, winner flair, landing map, sound.

### Stretch

- Nightly final, squads, avatars.

If time runs short, cut from the bottom. Nothing in "Must ship" is cut to make room for a "Should".

## 13. Order of work

The owner's instruction on approval: do not pace the work to these dates. Finish as much as possible as early as possible, and start the next block as soon as the previous one is done. The dates are the latest each block can land, not when it should start. The only fixed date is the submission deadline.

| Latest by | Work |
|---|---|
| Nov 28–29 | Design approved. Plan written. Node upgraded. Scaffold running on a test subreddit. |
| Nov 30–Dec 2 | Rules engine with tests. Server run lifecycle. Client board and the move loop, end to end against house players. |
| Dec 3 | Recorded routes as opponents. Leaderboard. Result card. Scheduled daily post, running on the demo subreddit from this day. |
| Dec 4–5 | Visual identity, motion, coaching, twists. |
| Dec 6 | Reddit layer. README. |
| Dec 7 | Demo subreddit with several days of real posts. Video. Fix list. |
| Dec 8 | Final upload and submission by noon Pacific. |

Things only the owner can do:

- Log in to Devvit with their Reddit account.
- Create the public demo subreddit (fewer than 200 members) by Dec 2. Development happens on a separate private subreddit that Reddit's tooling creates automatically, which keeps broken test posts out of what judges see.
- Play the daily builds from Dec 3, so real routes exist and problems surface early. The demo subreddit then holds about six days of real posts by the deadline, with no back-filled or invented history.
- Submit the Devpost form.

## 14. Risks

| Risk | Response |
|---|---|
| Devvit behaves differently from the docs | Scaffold first, before any game code. |
| The game is not fun with real people | Every number is configuration. The owner plays daily from Dec 3. |
| Judges meet only house players | House players must make a good match on their own. Seed the demo subreddit with real runs across several days. |
| Result comments post from the app account | Write the comment text so it reads correctly from either account. |
| The post is cramped in the feed | The feed shows only the start card. The game opens in the expanded view. |
| It reads as a clone | No shooting and no existing game's name, map or art. The mechanic is a grid game of reading a crowd. |
| The look is generic | One identity, custom-drawn assets, reviewed against the anti-goal before submission. |

## 15. Open questions for the owner

None of these block the build plan.

1. Can a few other people play on the demo subreddit from Dec 3? If the owner is the only real player, judges will meet almost only house players.
2. Is "Final Circle" the name to ship, or a placeholder?
3. Should the repo be made public for the submission?
