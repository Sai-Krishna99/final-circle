# Final Circle Reddit App Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The real game running on a Reddit post: storage on Reddit's Redis, the routes the screen calls, the daily post, and a first plain screen that can be played from landing to result.

**Architecture:** A `RedisStore` implements the existing `GameStore` contract against a narrow `RedisLike` interface, so it is tested with an in-memory fake and handed the real client on Reddit. Routes are built by a factory that takes its dependencies, so they are tested with Hono's `app.request` and the in-memory store. Only `src/server/index.ts` and `src/server/platform.ts` touch `@devvit/web/server`. The screen is plain React with no design work; the designed look is the next plan.

**Tech Stack:** TypeScript, Hono, React 19, Tailwind 4, Vitest, Devvit Web 0.15.6, Node 24.

**Spec:** `docs/superpowers/specs/2026-11-28-final-circle-design.md` (sections 6 to 9 and 11).

This is plan 3. It builds on plans 1 and 2, including their "Changes after the final review" sections. The owner waived a separate plan review on 2026-11-28 ("you can go ahead").

## Global Constraints

- Platform facts were measured on 2026-11-28 and are binding: `set(key, value, { nx: true })` returns `"OK"` or `""`; `get` and `hGet` return `undefined` for a missing key; `hSetNX` returns 1 or 0; `exec()` returns an array, and throws `redis: transaction failed` when a watched key changed; sorted-set ties order by member bytes.
- Client-facing routes start `/api/`. Menu, trigger and scheduler routes start `/internal/`.
- The island always comes from the post (`getPostIsland`), never from the request.
- Nothing sent to the browser may contain a seed, a route's squares (except the player's own), a persona or a user id.
- Never run `devvit publish`. There is no `launch` script.
- All keys start `fc:`.
- No Snoo artwork, no links off Reddit, no `window.alert`.
- Test-first for everything except `src/server/index.ts`, `src/server/platform.ts` and the React components, which are checked on Reddit.
- Conventional commits with no author or co-author lines.

## Review Focus

1. **Two finishes at the same instant by different players:** both routes must be recorded; neither may be dropped because the other changed the routes hash first. Tested in Task 1.
2. **A post with no island recorded** (made by hand, or the template's first post): it must open as today's island, not as an error. Tested in Task 5.
3. **A request body that is not what the screen sends** (missing fields, strings for numbers, a cell of 3.5): rejected with a 400, never a 500 and never stored. Tested in Task 3.
4. **The daily job running twice** (a retry, or a moderator pressing the menu action as it fires): one scheduled post per island. Tested in Task 4.
5. **A logged-out visitor:** sees the start card and a prompt to log in; gets a 401 from run and move; never creates a run. Tested in Task 3.

---

## File Structure

| File | Responsibility |
|---|---|
| `src/server/game/redisStore.ts` | `RedisLike`, `RedisStore`. |
| `src/server/game/fakeRedis.ts` | In-memory `RedisLike` for tests, behaving as measured. |
| `src/shared/protocol.ts` | Every type the browser and server exchange. |
| `src/shared/twists.ts` | A label and one-line description per twist. |
| `src/server/game/posts.ts` | Creating the daily post once; the daily job. |
| `src/server/routes/game.ts` | `createGameApi(deps)`: `/api` routes. |
| `src/server/routes/internal.ts` | `createInternalApi(deps)`: menu, trigger and scheduler routes. |
| `src/server/platform.ts` | The only Devvit glue: session, secret, post submission. |
| `src/server/index.ts` | Composition. |
| `src/client/api.ts`, `src/client/copy.ts` | Fetch wrappers; turning views into sentences. |
| `src/client/game.tsx`, `src/client/splash.tsx`, `src/client/components/*` | The plain screen. |

Removed: the template's `routes/api.ts`, `routes/forms.ts`, `routes/menu.ts`, `routes/triggers.ts`, `routes/probe.ts`, `core/post.ts`, `shared/api.ts`, `client/hooks/useCounter.ts`, `public/snoo.png`.

---

### Task 1: Redis store

**Files:** Create `src/server/game/redisStore.ts`, `src/server/game/fakeRedis.ts`. Test `src/server/game/redisStore.test.ts`. Modify `src/server/game/store.ts`, `memoryStore.ts`, `storeContract.ts`.

**Interfaces — produces:**

```ts
export interface RedisTx {
  multi(): Promise<void>;
  exec(): Promise<unknown[]>;          // throws if a watched key changed
  unwatch(): Promise<unknown>;
  set(key: string, value: string): Promise<unknown>;
  hSet(key: string, fieldValues: Record<string, string>): Promise<unknown>;
  hIncrBy(key: string, field: string, value: number): Promise<unknown>;
  zAdd(key: string, ...members: { member: string; score: number }[]): Promise<unknown>;
}
export interface RedisLike {
  get(key: string): Promise<string | undefined>;
  set(key: string, value: string, options?: { nx?: boolean }): Promise<string>;
  del(...keys: string[]): Promise<void>;
  hGet(key: string, field: string): Promise<string | undefined>;
  hMGet(key: string, fields: string[]): Promise<(string | null)[]>;
  hGetAll(key: string): Promise<Record<string, string>>;
  hLen(key: string): Promise<number>;
  zRange(key: string, start: number, stop: number, options: { by: 'rank'; reverse?: boolean }): Promise<{ member: string; score: number }[]>;
  watch(...keys: string[]): Promise<RedisTx>;
}
export class RedisStore implements GameStore { constructor(redis: RedisLike) }
export class FakeRedis implements RedisLike {}
```

`GameStore` gains two methods (also on `MemoryStore`, with contract cases):

```ts
claimDailyPost(islandId: string): Promise<boolean>;   // true the first time only
releaseDailyPost(islandId: string): Promise<void>;    // undo a claim whose post failed
```

Keys: run `fc:run:{island}:{user}:{official|practice}` (JSON string); routes hash `fc:routes:{island}` (field user id); `fc:recent:{island}` sorted set (score `finishedAt`, member user id); `fc:board:{island}` sorted set (score `boardScore`, member 15-digit zero-padded `finishedAt` + `:` + user id); `fc:landings:{island}` hash; `fc:stats:{user}`; `fc:winner:{island}`; `fc:rules:{island}`; `fc:post:{postId}`; `fc:daily:{island}`.

- [ ] **Step 1: Write the failing tests**

```ts
describeStore('RedisStore', () => new RedisStore(new FakeRedis()));
// FakeRedis behaves as measured: set nx returns 'OK' then '' and keeps the first value; get/hGet of a missing key are undefined;
//   hGetAll of a missing hash is {}; zRange by rank orders equal scores by member; exec returns one reply per queued command;
//   exec throws /transaction failed/ and writes nothing if a watched key was changed after watch
// two different users' routes added at the same moment (Promise.all) are both recorded, both on the leaderboard, landings count 2
// twenty users' routes added at once are all recorded
// the same user's route added twice at once is recorded once
// saveRun under contention: of two saves for the same round at once, exactly one returns true
// contract additions: claimDailyPost is true once then false; after releaseDailyPost it is true again; islands are separate
```

- [ ] **Step 2: Run** `npm test -- redisStore` — Expected: FAIL, modules missing.
- [ ] **Step 3: Implement.** `createRun`: `set nx`; if refused and the stored run is a finished practice run, replace it inside a watch/multi/exec. `saveRun`: watch the run key, compare `startedAt` and `choices.length`, then multi/set/exec; a thrown exec means false. `addRoute`: watch the routes hash; if the user has a route, unwatch and return false; otherwise multi (hSet route, zAdd recent, zAdd board, hIncrBy landing) and exec; on a thrown exec retry, up to 8 times, re-checking for the user's route each time. `pinIslandRules`: `set nx` then `get`.
- [ ] **Step 4: Run** `npm test && npm run typecheck && npm run lint` — Expected: PASS.
- [ ] **Step 5: Commit** `feat: store the game on Redis`

---

### Task 2: Protocol types, twist labels and the start card

**Files:** Create `src/shared/protocol.ts`, `src/shared/twists.ts`. Modify `src/server/game/service.ts`. Test `src/server/game/card.test.ts`, `src/shared/twists.test.ts`.

**Interfaces — produces:**

```ts
// protocol.ts (types only; RunSnapshot, SeatName, RunOutcome and IslandSummary move here and are re-exported by service.ts)
export interface BoardRow { username: string; place: number; shared: boolean; gear: number; hearts: number; late: boolean }
export interface ResultsView {
  island: IslandSummary; played: number; leaderboard: BoardRow[];
  yours: (BoardRow & { route: Cell[]; rank: number | null }) | null;   // rank among the top 100, else null
  landings: number[] | null; winner: { username: string; gear: number } | null;
  stats: { streak: number; runs: number; wins: number };
}
export interface StartCard {
  island: IslandSummary; played: number; loggedIn: boolean;
  yours: BoardRow | null;                                  // the visitor's finished official run on this island
  inProgress: boolean;                                     // an official run started and not finished
  yesterday: { username: string; gear: number } | null;    // the recorded winner of the island before this one
  streak: number;
}
export interface MoveRequest { round: number; cell: number; practice?: boolean }
export type ApiError = { error: { code: 'login' | 'no-island' | 'bad-request' | 'state' | 'illegal' | 'server'; message: string } };

// twists.ts
export const TWIST_INFO: Record<TwistId, { label: string; blurb: string }>;

// service.ts
card(islandId: string, now: number, userId: string | null): Promise<StartCard>;
resultsView(session: Session, islandId: string): Promise<ResultsView>;
```

- [ ] **Step 1: Write the failing tests**

```ts
// TWIST_INFO has an entry for every id in TWIST_IDS; each label is 2-3 words, each blurb one sentence under 90 characters; 'none' is labelled 'Standard island'
// card for a logged-out visitor (userId null): loggedIn false, yours null, inProgress false, streak 0, played counts routes, island summary present; creates no run
// card for a player mid-run: inProgress true, yours null
// card after finishing: yours has the player's place and gear and no route or user id
// card.yesterday is the previous island's recorded winner once closeIsland has run for it, else null
// card streak: shown only if the player's last finished day is the card's `now` day or the day before; otherwise 0
// card refuses an island whose day has not started
// resultsView: leaderboard rows carry no userId and no route; yours.route is the player's own; yours.rank is their 1-based position; stats has no lastPlayedOn
// JSON.stringify of card and resultsView never contains 't2_' or 'userId'
```

- [ ] **Step 2: Run** `npm test -- card twists` — Expected: FAIL.
- [ ] **Step 3: Implement.** Twist copy: Standard island / "No twist today."; Rich island / "More gear on the ground than usual."; Heavy drop / "The last crate is worth 8."; Three hearts / "Everyone starts with three hearts."; Double drop / "Two crates land on Move 2."; Fog / "You can see how many players are on a square, not their gear."
- [ ] **Step 4: Run** the whole suite, type check and lint — Expected: PASS.
- [ ] **Step 5: Commit** `feat: add the start card and browser-facing result types`

---

### Task 3: Game routes

**Files:** Create `src/server/routes/game.ts`. Test `src/server/routes/game.test.ts`.

**Interfaces — produces:**

```ts
export interface GameApiDeps {
  service(): Promise<GameService>;
  session(): Promise<Session | null>;     // null when logged out
  islandId(): Promise<string | null>;     // the island of the post being viewed
  now(): number;
}
export function createGameApi(deps: GameApiDeps): Hono;
// GET  /card                     -> StartCard
// GET  /run?practice=1           -> RunSnapshot
// POST /move  (MoveRequest)      -> RunSnapshot
// GET  /results                  -> ResultsView
```

Errors are `ApiError` with status 401 (`login`), 404 (`no-island`), 400 (`bad-request`, `illegal`), 409 (`state`), 500 (`server`).

- [ ] **Step 1: Write the failing tests** (deps built on `MemoryStore`, requests through `app.request`)

```ts
// GET /card works logged out (200, loggedIn false) and creates no run
// GET /run logged out is 401 'login'; POST /move logged out is 401 and stores nothing
// any route with islandId() null is 404 'no-island'
// GET /run returns a snapshot at round 0; POST /move { round: 0, cell } returns round 1
// POST /move with the wrong round is 409 'state'; with an illegal cell is 400 'illegal'
// POST /move bodies rejected with 400 'bad-request' and nothing stored: not JSON, {}, { round: '0', cell: 3 }, { round: 0, cell: 3.5 }, { round: 0, cell: -1 }, { round: 0, cell: 49 }, { round: 0 }
// practice: GET /run?practice=1 before finishing is 409; after finishing it returns practice true; POST /move { practice: true } advances the practice run only
// GET /results returns a ResultsView
// a full run through the routes ends with outcome set
// no response body from any route contains 'seed', 'persona' or 't2_'
// an unexpected error from the service is 500 'server' with a generic message (no stack, no internals)
```

- [ ] **Step 2: Run** `npm test -- routes/game` — Expected: FAIL.
- [ ] **Step 3: Implement** `createGameApi`.
- [ ] **Step 4: Run** the whole suite, type check and lint — Expected: PASS.
- [ ] **Step 5: Commit** `feat: add the game's API routes`

---

### Task 4: The daily post

**Files:** Create `src/server/game/posts.ts`. Test `src/server/game/posts.test.ts`.

**Interfaces — produces:**

```ts
export function postTitle(daily: { number: number; name: string; twist: TwistId }): string;  // 'Final Circle #8: Salt Marsh' or '... (Heavy drop)'
export interface PostDeps { store: GameStore; keyed: Keyed; submit(title: string): Promise<string> }  // submit returns the new post id
export function createDailyPost(deps: PostDeps, now: number, force?: boolean): Promise<{ postId: string | null; islandId: string; created: boolean }>;
export function islandForPost(store: GameStore, postId: string, now: number): Promise<string>;
export function runDailyJob(deps: PostDeps & { service: GameService }, now: number): Promise<void>;  // today's post, then close yesterday
```

- [ ] **Step 1: Write the failing tests**

```ts
// postTitle: 'Final Circle #1: <name>' for a plain day; 'Final Circle #3: <name> (Heavy drop)' for a twist day
// createDailyPost submits once, maps the new post to today's island, and reports created true
// a second call the same day submits nothing and reports created false
// two calls at once submit exactly one post
// if submit throws, the error propagates, the claim is released, and the next call submits
// force: true submits another post for the same island even after one exists, and maps it too
// the title uses the island's pinned rules (pin 'fog' first: the title says '(Fog)')
// islandForPost returns the recorded island; for an unrecorded post it records and returns today's island, and returns the same island the next day
// runDailyJob creates today's post and records yesterday's winner when yesterday had on-time routes; with no routes yesterday it still creates the post
// runDailyJob twice creates one post and leaves the winner unchanged
```

- [ ] **Step 2: Run** `npm test -- posts` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the whole suite, type check and lint — Expected: PASS.
- [ ] **Step 5: Commit** `feat: create the daily post and close the day before`

---

### Task 5: Wiring to Reddit

**Files:** Create `src/server/platform.ts`, `src/server/routes/internal.ts`. Modify `src/server/index.ts`, `devvit.json`. Delete the template files listed above. Test `src/server/routes/internal.test.ts`.

**Interfaces — produces:**

```ts
// internal.ts
export interface InternalDeps { runDailyJob(now: number): Promise<void>; createPostNow(now: number): Promise<string | null>; subredditName(): string; now(): number }
export function createInternalApi(deps: InternalDeps): Hono;
// POST /cron/daily            -> runs the daily job; always 200 with { status }
// POST /menu/create-post      -> creates a post now; UiResponse navigating to it, or a toast on failure
// POST /triggers/on-app-install -> runs the daily job

// platform.ts (Devvit glue, not unit tested)
export function ensureSecret(redis: RedisLike, make: () => string): Promise<string>;  // unit tested: created once with set nx, the same value thereafter
```

`devvit.json`: scheduler task `daily` with cron `1 0 * * *` and endpoint `/internal/cron/daily`; one menu item "Final Circle: create today's post" for moderators at `/internal/menu/create-post`; trigger `onAppInstall`; no forms. Keep the `dev` block the tooling added.

- [ ] **Step 1: Write the failing tests**

```ts
// POST /cron/daily calls runDailyJob once and returns 200; if the job throws it still returns 200 with status 'error' (so Reddit does not retry-storm) and logs
// POST /menu/create-post returns { navigateTo: 'https://reddit.com/r/<sub>/comments/<id>' } on success and { showToast } when it fails or returns null
// POST /triggers/on-app-install calls runDailyJob
// ensureSecret returns the same 64-character hex string on every call and from two calls at once
```

- [ ] **Step 2: Run** `npm test -- internal` — Expected: FAIL.
- [ ] **Step 3: Implement,** then rewrite `src/server/index.ts` to compose: `RedisStore(redis)`, `ensureSecret`, `GameService`, `createGameApi` at `/api`, `createInternalApi` at `/internal`. `islandId()` is `islandForPost(store, context.postId, now)`. `session()` is null without `context.userId`.
- [ ] **Step 4: Run** the whole suite, type check, lint and `npm run build` — Expected: PASS and a build.
- [ ] **Step 5: Commit** `feat: wire the game service to Reddit`

---

### Task 6: First playable screen

**Files:** Create `src/client/api.ts`, `src/client/copy.ts`, `src/client/components/Board.tsx`, `RoundCard.tsx`, `ResultCard.tsx`. Rewrite `src/client/game.tsx`, `src/client/splash.tsx`, the two HTML titles. Test `src/client/copy.test.ts`.

**Interfaces — produces:**

```ts
// copy.ts (pure; the only tested part of the client)
export function roundLabel(round: number): string;                              // 'Landing', 'Move 1', 'Move 2', 'Move 3', 'Last square'
export function actionLabel(board: BoardView, selected: Cell | null): string;   // 'Tap a square to land', 'Land on C4', 'Stay on C4', 'Move to D4', 'Go to the last square'
export function describeRound(view: RoundView, seats: SeatName[]): { tone: 'good' | 'bad' | 'plain'; text: string } | null;
export function crateLine(view: RoundView, seats: SeatName[]): string | null;
export function outcomeLine(outcome: RunOutcome, seats: SeatName[]): string;
export function ordinal(n: number): string;
```

- [ ] **Step 1: Write the failing tests** — the sentences are the playtest's, with seat names in place of bot names:

```ts
// ordinal: 1st 2nd 3rd 4th 11th 12th 13th 21st 22nd 101st 111th
// actionLabel for each of the five cases above
// describeRound: alone with gear 'C4: nobody else here. You pick up 2 gear.'; alone, nothing 'C4: nobody else here, and nothing to pick up.'
//   strongest 'C4: you had the most gear (5 vs 2). You take the 3 gear.'; strongest on an empty square '... Nothing to take here.'
//   tied with a share 'C4: tied on 1 gear with 2 others. You split the gear: +1 each.'; tied, nothing 'C4: tied on 0 gear with 1 other. Nothing to split, and nobody is hurt.'
//   beaten 'C4: ann had 5 gear to your 2. You lose a heart.'; beaten and out adds ' You are out.'; beaten by a tie above 'C4: 2 players had 5 gear to your 2. You lose a heart.'
//   already out: null; the last square uses 'The last square' in place of the cell
// crateLine: 'Crate: ann took it at D5.'; '... 3 players split it at D5.'; 'Crate: nobody reached D5. It is still there.'; you took it: null; no crate: null
// outcomeLine: 'You won with 9 gear.'; 'Joint 1st with ann on 9 gear.'; '5th of 24 with 3 gear. ann won.'
```

- [ ] **Step 2: Run** `npm test -- copy` — Expected: FAIL.
- [ ] **Step 3: Implement `copy.ts`,** then the screen. Splash: island number, name, twist label and blurb, how many have played, yesterday's winner, the visitor's result if they have one, and one button (Play, Resume, or See result) that calls `requestExpandedMode(event.nativeEvent, 'game')`; logged out, the button reads "Log in to play" and is disabled. Game: a status line, the 7×7 board (ground gear, crate badges, player counts, strongest-gear tag, legal squares ringed, selection filled), one action button labelled by `actionLabel`, the last round's card, and after the match the outcome line, the leaderboard and a practice button. It must fit a 375-pixel-wide frame without scrolling sideways. No design work beyond legibility.
- [ ] **Step 4: Run** the whole suite, type check, lint and build — Expected: PASS and a build.
- [ ] **Step 5: Commit** `feat: add a first playable screen`

---

### Task 7: Check on Reddit

- [ ] **Step 1:** With the playtest running, have the owner open the post, play a full run, and report or screenshot each stage. Read the server log for errors.
- [ ] **Step 2:** Fix what that shows, test-first where a rule was wrong.
- [ ] **Step 3: Commit** any fixes.
