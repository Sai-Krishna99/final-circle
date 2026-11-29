# Reddit Layer Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Finish what ties the game to Reddit: a fifth twist, the winner's route on the result, a link from an old island to today's post, the result as a comment, and flair for the day's winner.

**Architecture:** The service stays free of the platform. Each Reddit call (comment, flair, results thread, post link) is a function passed in through `GameApiDeps` or `PostDeps` and implemented in `src/server/platform.ts`, so every rule around it (who may comment, once only, what the text says, when flair is given) is tested without Reddit. The browser receives finished text and URLs; it never builds them.

**Tech Stack:** As before: Devvit Web 0.15.6 (Hono server, Redis, React 19 client), Vitest, the local preview (`npm run preview`).

**Spec:** `docs/superpowers/specs/2026-11-28-final-circle-design.md` (sections 7, 8.5, 8.6 and 9). This is plan 5. It builds on plans 1 to 4, including their "Changes after the final review" sections. The owner waived separate plan reviews on 2026-11-28.

## Global Constraints

- Platform facts read from the Devvit docs and the installed types on 2026-11-29, not yet run:
  - A comment for the user is `reddit.submitComment({ id, text, runAs: 'USER' })` and needs `permissions.reddit.asUser: ["SUBMIT_COMMENT"]` in `devvit.json`. Until Reddit approves the app it posts from the app account unless the app owner takes the action.
  - Reddit's rules for user actions: only on an explicit manual action from a button that says what it does; never automatic; never a condition for any other feature. Reddit prefers result comments as replies to one stickied comment.
  - `comment.distinguish(true)` stickies a comment made by the app.
  - `reddit.setUserFlair({ subredditName, username, text })` returns nothing. Whether it needs user flair switched on in the subreddit is unknown.
  - The client navigates with `navigateTo(url)` from `@devvit/web/client`; the URL must be http or https. The documented form is `https://www.reddit.com/r/<subreddit>/comments/<id without t3_>/`.
- Nothing sent to the browser may contain a seed, a persona or a user id. Another player's squares are sent in one case only: the winner of the player's own finished match (Task 2).
- The comment text is generated on the server from the stored run. It names the player in the third person, so it reads correctly from the player's account and from the app account. It never contains a square, so it spoils nothing.
- One result comment per player per island. Practice runs cannot be posted.
- A Reddit call that fails must not break the game: the daily post is still created when the thread or flair fails, and the result still shows when the comment fails.
- Island rules are pinned. Changing a twist's numbers must not change an island that has been opened.
- No scrolling at phone size (390 wide, 640 to 844 tall) on any screen. Measured in the preview at 390x640, 700, 741, 776, 844 and 360x640.
- Nothing mocked: a control appears only when it works.
- All keys start `fc:`. Client-facing routes start `/api/`.
- Never run `devvit publish`.
- Test-first for everything except `src/server/index.ts`, `src/server/platform.ts` and `devvit.json`, which are checked on Reddit.
- Conventional commits with no author or co-author lines.

## Review Focus

- A second request to post the same result (double tap, two tabs): exactly one comment exists afterwards.
- The comment call fails after the claim: the claim is given back and the player can try again.
- An island with no on-time winner, and a flair call that throws: the daily post is still created, and flair is tried again on the next hourly run until it succeeds once.
- An old island opened before today's post exists (the first minute after 00:00 UTC): no link is shown, and nothing fails.
- The player won outright, or shared first place: the winner's route shows another winner if there is one, and no control when there is none.

---

### Task 1: Double drop, retuned, as the fifth twist

Measured on 2026-11-29 with `simulate` (200 seeds x 30 matches, two seed sets): the player with the most gear after Move 2 wins 53% of standard matches, 62% with crates `[[3],[4,4],[5]]`, and 52 to 53% with `[[3],[3,3],[6]]`.

**Files:** Modify `src/shared/engine/config.ts`, `src/shared/twists.ts`, `src/server/game/daily.ts`. Tests: `src/shared/engine/config.test.ts`, `src/shared/engine/sim.test.ts`, `src/server/game/daily.test.ts`.

**Interfaces:** Produces `configFor('double-drop').crates` = `[[3], [3, 3], [6]]`; `LAUNCH_TWISTS` = `['none', 'rich-island', 'heavy-drop', 'three-hearts', 'fog', 'double-drop']`.

- [ ] Tests first: the new crate numbers; `LAUNCH_TWISTS` has six entries and five that are not `none`; `dailyRules('2026-12-06').twist` is `'double-drop'` and `dailyRules('2026-12-07').twist` is `'none'`; with seeds `Array.from({ length: 100 }, (_, i) => 1000 + i * 13)` and 20 matches each, `leaderAfterMove2Wins` for double drop is within 0.06 of the standard value.
- [ ] Run them, see them fail, then change the numbers and the rotation.
- [ ] Copy in `TWIST_INFO`: double drop blurb "Two crates of 3 land on Move 2, and the last crate is worth 6." (one sentence, as the existing test requires); standard island blurb "No twist on this island." (a post outlives its day).
- [ ] `npm test`, commit `feat: retune double drop and add it to the rotation`.

### Task 2: The winner's route

The winner here is the winner of the player's own match: it is the route that explains the result.

**Files:** Modify `src/shared/protocol.ts`, `src/server/game/service.ts`, `src/client/copy.ts`, `src/client/components/ResultScreen.tsx`, `src/client/index.css`, `src/client/fixtures.ts`. Tests: `src/server/game/service.test.ts`, `src/client/copy.test.ts`, `src/client/screens.test.tsx`.

**Interfaces:**

```ts
// protocol.ts
export interface WinnerRoute {
  /** Index into `seats`. Never 0. */
  seat: number;
  /** One per round, oldest first: the square stood on and the gear held after that round. */
  stops: { cell: Cell; gear: number }[];
}
// RunSnapshot gains:
winner: WinnerRoute | null;
// copy.ts
export function winnerSteps(snapshot: RunSnapshot): { tag: string; where: string; what: string }[];
```

- [ ] Service tests: `winner` is null while the run is unfinished; on a finished run it is the lowest seat in `outcome.winners` other than 0, with five stops read from the replayed states (`states[round + 1].position[seat]` and `.gear[seat]`); it is null when seat 0 is the only winner; it is present on a finished practice run; the same run opened again gives the same `winner`.
- [ ] Implement in `snapshotOf`.
- [ ] Copy tests: `winnerSteps` returns `[]` without a winner; otherwise a first line `{ tag: '1st', where: <name>, what: 'House player' | '' }` followed by one line per stop with the same tags as `routeSteps` and `what` = `'<n> gear'`.
- [ ] Screen tests: the result has a "Winner's route" control only when `winner` is set; the three views are "Your route", "Winner's route", "Where everyone landed"; a result with no winner and no landings shows no control at all.
- [ ] Implement: the two stacked toggles become one segmented row inside the aside (`fc-seg`, 40px tall, visible labels "Yours", "Winner", "Landed", full names in `aria-label`), so three views cost less height than two did. The winner's legs and stops reuse the route drawing with a `rival` class in ink, not the player's colour.
- [ ] `npm test && npm run typecheck && npm run lint`, commit `feat: show the winner's route on the result`.

### Task 3: From an old island to today's

**Files:** Modify `src/server/game/store.ts`, `memoryStore.ts`, `redisStore.ts`, `storeContract.ts`, `posts.ts`, `service.ts`, `src/server/routes/game.ts`, `src/server/routes/internal.ts`, `src/server/index.ts`, `src/server/platform.ts`, `src/shared/protocol.ts`, `src/client/components/ResultScreen.tsx`, `src/client/components/StartCardView.tsx`, `src/client/game.tsx`, `src/client/splash.tsx`. Tests beside each tested file.

**Interfaces:**

```ts
// store.ts (key fc:island-post:<islandId>)
/** The newest post made for an island. */
setIslandPost(islandId: string, postId: string): Promise<void>;
getIslandPost(islandId: string): Promise<string | null>;
// posts.ts
export function postUrl(subredditName: string, postId: string): string; // https://www.reddit.com/r/<name>/comments/<id without t3_>/
// protocol.ts
export interface TodayLink { number: number; name: string; url: string }
// StartCard and ResultsView gain:
today: TodayLink | null;
// service.ts: card and resultsView take one more argument
type PostUrl = (postId: string) => string;
// routes/game.ts: GameApiDeps gains
postUrl(postId: string): string;
```

- [ ] Store contract tests: an island has no post until one is set; a later post replaces the earlier one; islands are kept apart.
- [ ] `createDailyPost` test: the island's post is recorded for a scheduled post and for a forced one.
- [ ] `postUrl` test: `postUrl('final_circle_dev', 't3_abc12')` is `https://www.reddit.com/r/final_circle_dev/comments/abc12/`, and an id without the prefix gives the same. The menu route uses it too.
- [ ] Service tests: `today` is null on today's island; null on an old island when today has no post; otherwise today's number, name and URL; the same on `card` for a logged-out visitor.
- [ ] Implement store, posts, service and the routes; wire `postUrl` in `index.ts` from `currentSubredditName()`.
- [ ] Screen tests: with `today` set, the result's foot shows a "Today's island: #7 Gull Reach" button instead of the countdown, and the start card shows the same button instead of its footnote; without it both read as before.
- [ ] Implement with `onToday: (url: string) => void` passed down from `game.tsx` and `splash.tsx`, which call `navigateTo(url)`.
- [ ] Checks, commit `feat: link an old island to today's post`.

### Task 4: Post the result as a comment

**Files:** Create `src/server/game/comment.ts` and its test. Modify `devvit.json`, `store.ts`, `memoryStore.ts`, `redisStore.ts`, `storeContract.ts`, `posts.ts`, `service.ts`, `routes/game.ts`, `index.ts`, `platform.ts`, `src/shared/protocol.ts`, `src/client/api.ts`, `src/client/game.tsx`, `src/client/components/ResultScreen.tsx`, `src/client/index.css`. Tests beside each tested file.

**Interfaces:**

```ts
// comment.ts
export const THREAD_TEXT = 'Results thread. Finish your run, then use "Post result as comment" on the result screen to add yours as a reply.';
export function resultComment(entry: { username: string; island: IslandSummary; place: number; shared: boolean; players: number; gear: number; hearts: number; streak: number }): string;
// store.ts (keys fc:commented:<islandId>:<userId>, fc:thread:<postId>)
/** True the first time only. */
claimComment(islandId: string, userId: string): Promise<boolean>;
releaseComment(islandId: string, userId: string): Promise<void>;
hasCommented(islandId: string, userId: string): Promise<boolean>;
setPostThread(postId: string, commentId: string): Promise<void>;
getPostThread(postId: string): Promise<string | null>;
// posts.ts: PostDeps gains
/** Posts the stickied results comment on a new post and returns its id. */
startThread(postId: string, text: string): Promise<string>;
// service.ts
postResult(session: Session, islandId: string, post: (text: string) => Promise<void>): Promise<void>;
// routes/game.ts: GameApiDeps gains
/** Posts a comment for the visitor on the post being viewed. */
postComment(text: string): Promise<void>;
// protocol.ts: ResultsView gains
commented: boolean;
// api.ts
export const postResult = (): Promise<{ posted: true }>;
```

Exact sentences for `resultComment` (island 5 "Salt Marsh", fog; the twist is left out on a standard island; a streak below 2 adds nothing):

- Won outright: `**ann** won Island 5, Salt Marsh (Fog bank) with 11 gear and 2 hearts left.`
- Shared first: `**ann** shared 1st of 24 on Island 5, Salt Marsh (Fog bank): 11 gear, 2 hearts left.`
- Other places: `**ann** finished 3rd of 24 on Island 5, Salt Marsh (Fog bank): 9 gear, 1 heart left.` With `shared`, "finished joint 3rd".
- No hearts: "no hearts left". Streak of 4: the sentence is followed by ` Streak: 4 days.`

- [ ] `resultComment` tests for each sentence above. Implement.
- [ ] Store contract tests: a comment is claimed once per island and player, and again after a release; `hasCommented` follows the claim; a post has no thread until one is set.
- [ ] `createDailyPost` tests: the thread is started with `THREAD_TEXT` and its id stored; when `startThread` throws, the post is still created and its island still recorded.
- [ ] Service tests: `postResult` refuses (RunStateError) a player with no finished official run; posts the text built from the stored route, the run's `outcome.players` and the live streak; refuses a second call without posting; gives the claim back when `post` throws, and rethrows; `resultsView().commented` is false, then true.
- [ ] Route tests: `POST /api/comment` answers `{ posted: true }`; 401 logged out; 409 `state` when already posted or not finished; 500 `server` when the platform call fails.
- [ ] Implement. In `index.ts`, `postComment` replies to the post's stored thread when there is one, else comments on the post. In `platform.ts`: `submitComment(parentId, text)` with `runAs: 'USER'`, and `startThread` (comment as the app, then `distinguish(true)`).
- [ ] `devvit.json`: add `"permissions": { "redis": true, "reddit": { "enable": true, "asUser": ["SUBMIT_COMMENT"] } }`.
- [ ] Screen tests: an official result with results loaded and `commented` false shows an enabled "Post result as comment" button; with `commented` true the button is disabled and reads "Posted to the comments"; a practice result and a result whose leaderboard failed to load show no such button.
- [ ] Implement: the foot is a row of two buttons (practice, comment) above one small line (the today link, else streak and countdown). `.fc-result` gives up 20px of map (`100dvh - 490px`) to pay for the second row. `game.tsx` calls `postResult()`, then marks the result as posted; a failure appears in the error line.
- [ ] Checks, commit `feat: post a result as a comment`.

### Task 5: Flair for the day's winner

**Files:** Modify `store.ts`, `memoryStore.ts`, `redisStore.ts`, `storeContract.ts`, `posts.ts`, `index.ts`, `platform.ts`. Tests: `storeContract.ts`, `posts.test.ts`.

**Interfaces:**

```ts
// store.ts (key fc:flair:<islandId>)
claimFlair(islandId: string): Promise<boolean>;
releaseFlair(islandId: string): Promise<void>;
// posts.ts: PostDeps gains
setFlair(username: string, text: string): Promise<void>;
export function flairText(daily: { number: number }): string; // "Island 5 winner"
```

- [ ] Store contract test: flair is claimed once per island, and again after a release.
- [ ] `runDailyJob` tests: after the close records a winner, `setFlair` is called once with the winner's name and `flairText` of the closed island; a second run does not call it again; no winner means no call; when `setFlair` throws, the job does not throw, today's post is still created, and the next run tries again.
- [ ] Implement in `runDailyJob`: close, then flair inside its own try and catch (log, release the claim). `platform.ts`: `reddit.setUserFlair({ subredditName: context.subredditName, username, text })`.
- [ ] Checks, commit `feat: give the day's winner a flair`.

### Task 6: Three carried-over fixes

**Files:** Modify `src/shared/protocol.ts`, `src/server/game/service.ts`, `src/client/boardModel.ts`, `src/client/components/Board.tsx`, `GameScreen.tsx`, `ResultScreen.tsx`, `MoveCard.tsx`. Tests beside each.

**Interfaces:** `IslandSummary` gains `hearts: number` (the island's pinned starting hearts). `boardModel.ts` gains `squareLabel(model: CellModel, fog: boolean): string`.

- [ ] Service test: `island.hearts` is the pinned config's value, also after the twist's default changes. Screens read it instead of `configFor(island.twist)`.
- [ ] `squareLabel` tests, exact strings: "C4. 2 gear on the ground. Crate of 3 lands this move. 2 players here, strongest has 6." and the variants for an empty square, the storm ("C4. In the storm."), the last square, the next crate, and fog (count only). Each square button uses it as its `aria-label`.
- [ ] The move card is `aria-live="polite"` (screen test).
- [ ] Checks, commit `fix: read hearts from the island's own rules and describe squares to screen readers`.

### Task 7: Preview, fit and the check on Reddit

**Files:** Modify `tools/preview.ts`.

- [ ] Preview: `postComment` logs the text; a second island for "today" when `PREVIEW_OLD=1`, so the today link shows; `postUrl` returns a local address.
- [ ] In the preview at the six sizes, light and dark: the result with three views, both foot buttons and the today link; the start card with the today link. No page scroll, no clipped line. Fix what does not fit.
- [ ] Upload with `npm run dev`. On r/final_circle_dev, check and record: a run still loads with the new `permissions` block; "Post result as comment" posts under the stickied thread on a post made after this build, and on the post itself for an older one; which account the comment comes from; the menu's "create today's post" opens the new post; the today link opens today's post from an old one.
- [ ] Flair cannot be seen until a day closes with a winner. Read the next daily job's log line after 00:01 UTC and record the result.
- [ ] Commit `chore: preview the Reddit layer`.

## Not in this plan

A "How it works" screen, sound, the README and app listing, and the remaining deferred items from plan 4 (practice marker at 360 wide, `vh` fallback, practice landing highlight, the fatal round's list of players).

---

## Changes after the final review

The whole-branch review (2026-11-29) found no Critical, four Important and ten Minor items.

**Different from the plan as written**

- The address builder is passed to `GameService` (third constructor argument) and to `createGame` as part of one `reddit` object (`RedditCalls & { postUrl }`). `card` and `resultsView` keep their arguments, and `GameApiDeps` has no `postUrl`.
- The winner is named in one line above the stops: `winnerLine` gives "Match winner: ann" or "Joint winner: ann". `winnerSteps` returns the stops only.
- The result map is its own component, `ResultReview` (`view` and `onView` passed in). The switch's buttons are named "Yours: your route", "Winner: the winner's route", "Landed: where everyone landed".
- `squareLabel(model, board)` takes the board, so it can say "You can land here" before landing.
- `ordinal` lives in `src/shared/words.ts`.
- `postOnce(post, alreadyPosted)` in `src/client/flow.ts`: a refusal counts as posted only if the server confirms it.
- `islandForPost` also records an island's post when none is recorded, so posts made before this build still get linked to.

**Fixed after the review, each test-first unless noted**

- `hasCommented` treats any missing value as not commented.
- A failed release (comment or flair) is logged and never replaces the real error or fails the daily job.
- A failed island-post record no longer stops the post or its thread.
- Underscores in usernames are escaped in the comment.
- Buttons keep their names while a request runs.
- Not testable here: `startThread` keeps the comment id when pinning fails; keyboard focus is visible on the view switch.

**Still open**

- The checks on Reddit in Task 7: the comment's account and its place under the pinned thread, the menu link, the today link, and flair after a day closes.
- A claim sticks if the server dies between claiming and calling Reddit. A retry after a false failure can post twice.
- Nothing announces a posted comment to a screen reader.
- Light theme, real devices and 320-wide phones are unmeasured.
