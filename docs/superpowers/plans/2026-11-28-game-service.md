# Final Circle Game Service Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ] `) syntax for tracking.

**Goal:** The server-side logic for a player's daily run (what they may see, the day's island, the lobby of opponents, moving, finishing, results), testable without Reddit's platform.

**Architecture:** A `GameService` class sits on the rules engine and talks to storage only through a small `GameStore` interface. Tests use an in-memory store; a later plan adds the Devvit Redis store and the HTTP routes. A run is stored as its lobby plus the player's choices, and the match is replayed from those on every request, so nothing can drift.

**Tech Stack:** TypeScript (strict), Vitest, `node:crypto` for the keyed hash. No new packages.

**Spec:** `docs/superpowers/specs/2026-11-28-final-circle-design.md` (sections 6, 7, 8 and 9).

This is plan 2. It builds on plan 1 (`docs/superpowers/plans/2026-11-28-rules-engine.md`, including its "Changes after the final review" section). Plan 3 will scaffold the Devvit app and connect this service to it.

## Global Constraints

- Nothing under `src/shared/` may import `node:` modules or anything from `src/server/`. The client will import `src/shared/`.
- `MatchState`, `RoundResult`, `Island` and any seed never leave the server. Everything sent to a player goes through `boardView` and `roundView`.
- Every seed and every random draw on the server comes from the keyed hash. `seedFromText` and `Math.random` are not used.
- No reading the clock inside the service: the caller passes `now` (milliseconds since 1970).
- House players are always named `House <Name>`. A recorded route always shows the username it was recorded under.
- Store methods are async and use only what Redis hashes, strings and sorted sets can do. No scanning for keys.
- Test-first for every task. Conventional commits with no author or co-author lines.
- Do not change `src/shared/engine/` except where a task says so.
- An island's id is its UTC date, `YYYY-MM-DD`.

## Review Focus

1. **The same request arriving twice** (a double tap, a retry): the second `move` for a round already played must be rejected and change nothing, and `open` must never build a second lobby. Tested in Task 6.
2. **A player who goes out early:** the rest of the match must resolve without them, the run must finish, and their short route must still work as an opponent in someone else's run. Tested in Tasks 5 and 6.
3. **A player who is their own opponent:** a player's recorded route must never appear in their own later practice lobby. Tested in Task 4.
4. **A run finished after its day ended:** it is marked late, appears on that island's leaderboard, and does not replace the recorded winner. Tested in Tasks 6 and 7.
5. **Anything secret in a response:** no snapshot may contain a seed, a crate beyond the next move, or another player's future squares. Tested in Tasks 1 and 8.

---

## File Structure

| File | Responsibility |
|---|---|
| `src/shared/view.ts` | `boardView` and `roundView`: what one player may see. Types shared with the client. |
| `src/server/game/daily.ts` | Keyed hash, island id from a time, the day's island, twist and name. |
| `src/server/game/store.ts` | `GameStore` interface and the record types. |
| `src/server/game/memoryStore.ts` | In-memory `GameStore` for tests. |
| `src/server/game/storeContract.ts` | The store's behaviour as a reusable test suite, so the Redis store can run the same tests later. |
| `src/server/game/lobby.ts` | Choosing a run's 23 opponents. |
| `src/server/game/replay.ts` | Rebuilding a match from a stored run. |
| `src/server/game/service.ts` | `GameService`: open, move, results, close. |
| `*.test.ts` beside each | Tests. |

---

### Task 1: What a player may see

**Files:**
- Create: `src/shared/view.ts`
- Test: `src/shared/view.test.ts`

**Interfaces:**
- Consumes: plan 1's `MatchState`, `RoundResult`, `Crate`, `Cell`, `legalMoves`, `isStanding`.
- Produces:

```ts
export interface SquareView { cell: Cell; ground: number; players: number; strongestOther: number | null }
export interface BoardView {
  round: number;            // the next round to play, 0–5
  finished: boolean;
  lastSquare: Cell;
  zone: number;             // furthest allowed distance from the last square this round; 0 once finished
  squares: SquareView[];    // all 49, in order
  crates: Crate[];          // only crates landing this round or the next
  you: { position: Cell; gear: number; hearts: number; standing: boolean };
  legal: Cell[];
  standing: number;
  players: number;
  fog: boolean;
}
export function boardView(state: MatchState, player: number): BoardView;

export interface RosterEntry { seat: number; gearBefore: number; gained: number; hurt: boolean; out: boolean }
export interface CrateNews { cell: Cell; gear: number; takers: number[]; contenders: number }
export interface RoundView {
  round: number;
  cell: Cell | null;        // the player's square; null if they were already out
  prize: number;
  roster: RosterEntry[];    // everyone on the player's square: most gear first, the player ahead of others level with them, then by seat
  crates: CrateNews[];      // one entry per crate that landed this round
}
export function roundView(result: RoundResult, player: number): RoundView;
```

- [ ] **Step 1: Write the failing test**

Build states with plan 1's `flatIsland`, `smallConfig`, `newMatch` and `resolveRound`.

```ts
// before landing: every square has players 0 and strongestOther null; you.position is -1; legal has 49 squares; zone is 99
// after landing [16, 16, 30] on ground {16: 2} (the two on 16 split it, 1 each): squares[16] is { cell: 16, ground: 0, players: 2, strongestOther: 1 } for player 0
//   squares[30].players is 1; for player 2, squares[30].strongestOther is null (nobody else there)
// strongestOther ignores the viewer: players 0 (gear 5) and 1 (gear 1) on one square => 1 for player 0, 5 for player 1
// a player who is out is not counted in players or strongestOther
// crates: island crates at rounds 1, 2, 3; at round 0 the view has only the round-1 crate; at round 1 the round-1 and round-2 crates; at round 3 only round 3; at round 4 none
// fog (smallConfig(n, { fog: true })): strongestOther is null on every square, players is still counted, fog is true
// finished match (round 5): finished true, legal [], zone 0
// JSON.stringify(boardView(...)) contains neither "seed" nor "crateSeed"
// roundView, clash where player 0 (gear 2) beats player 1 (gear 0) on a prize of 1 at 17:
//   for player 1: { round: 1, cell: 17, prize: 1, roster: [{ seat: 0, gearBefore: 2, gained: 1, hurt: false, out: false }, { seat: 1, gearBefore: 0, gained: 0, hurt: true, out: false }], crates: [] }
// roundView roster order on a three-way tie puts the viewing player first
// roundView marks out: true for a player whose last heart went this round
// roundView for a player who was already out: cell null, prize 0, roster []
// roundView crates: a crate taken alone => takers [seat], contenders 1; a crate nobody reached => takers [], contenders 0
// roundView under fog still shows gearBefore (the reveal is how players learn)
```

- [ ] **Step 2: Run it and confirm it fails**

Run: `npm test -- view`
Expected: FAIL, `view.ts` does not exist.

- [ ] **Step 3: Implement `boardView` and `roundView`**

`out` in a roster entry means the player's `outRound` in `result.state` equals `result.round`.

- [ ] **Step 4: Run the tests**

Run: `npm test && npm run typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/shared/view.ts src/shared/view.test.ts
git commit -m "feat: add the player's view of a match"
```

---

### Task 2: The day's island

**Files:**
- Create: `src/server/game/daily.ts`
- Test: `src/server/game/daily.test.ts`

**Interfaces:**
- Consumes: plan 1's `makeIsland`, `configFor`, `TwistId`, `GameConfig`, `Island`.
- Produces:

```ts
export type Keyed = (label: string) => number;                 // a secret-dependent number for a label
export function keyedWith(secret: string): Keyed;              // first 4 bytes, big-endian unsigned, of HMAC-SHA256(secret, label)
export const FIRST_ISLAND = '2026-12-01';
export const LAUNCH_TWISTS: readonly TwistId[];                // ['none', 'rich-island', 'heavy-drop', 'three-hearts', 'fog']
export function islandIdAt(now: number): string;               // UTC date
export function dayNumber(islandId: string): number;           // 1 for FIRST_ISLAND
export function closesAt(islandId: string): number;            // the first millisecond of the next UTC day
export interface DailyIsland { id: string; number: number; name: string; twist: TwistId; config: GameConfig; island: Island }
export function dailyIsland(keyed: Keyed, islandId: string): DailyIsland;
```

- [ ] **Step 1: Write the failing test**

```ts
expect(keyedWith('key')('The quick brown fox jumps over the lazy dog')).toBe(4156326900);
expect(keyedWith('test-secret')('ground:2026-12-01')).toBe(4114709393);
expect(keyedWith('test-secret')('crates:2026-12-01')).toBe(2751540149);
expect(islandIdAt(Date.UTC(2026, 11, 8, 23, 59, 59))).toBe('2026-12-08');
expect(islandIdAt(Date.UTC(2026, 11, 9, 0, 0, 0))).toBe('2026-12-09');
expect(dayNumber('2026-12-01')).toBe(1); expect(dayNumber('2026-12-08')).toBe(8); expect(dayNumber('2026-11-30')).toBe(0);
expect(closesAt('2026-12-08')).toBe(Date.UTC(2026, 11, 9));
const day = dailyIsland(keyedWith('test-secret'), '2026-12-01');
expect(day.island.seed).toBe(4114709393); expect(day.island.crateSeed).toBe(2751540149);
expect(day).toMatchObject({ id: '2026-12-01', number: 1, twist: 'none' });
// twists rotate: Dec 1 none, Dec 2 rich-island, Dec 3 heavy-drop, Dec 4 three-hearts, Dec 5 fog, Dec 6 none, Dec 8 heavy-drop; Nov 30 is fog
// day.config equals configFor(day.twist), and day.island was built with it (Dec 3's island has a +8 crate)
// name is two capitalised words separated by a space, the same every time for the same day, and at least 20 different names appear across 30 consecutive days
// a different secret gives a different island for the same day
// rejects an id that is not a real YYYY-MM-DD date ('2026-13-01', 'today') with an Error
```

- [ ] **Step 2: Run it and confirm it fails**

Run: `npm test -- daily`
Expected: FAIL, `daily.ts` does not exist.

- [ ] **Step 3: Implement `daily.ts`**

Seeds: `keyed('ground:' + id)` and `keyed('crates:' + id)`. Twist: `LAUNCH_TWISTS[(dayNumber - 1) mod 5]`, with a true modulo so earlier dates work. Name: one word from each of two lists of 16 (first words such as Salt, Gull, Amber, Low; second words such as Marsh, Ridge, Spit, Reach), indexed by `keyed('name-a:' + id) % 16` and `keyed('name-b:' + id) % 16`.

- [ ] **Step 4: Run the tests**

Run: `npm test && npm run typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/server/game/daily.ts src/server/game/daily.test.ts
git commit -m "feat: derive each day's island from a keyed hash"
```

---

### Task 3: Storage interface and the in-memory store

**Files:**
- Create: `src/server/game/store.ts`, `src/server/game/memoryStore.ts`, `src/server/game/storeContract.ts`
- Test: `src/server/game/memoryStore.test.ts`

**Interfaces:**
- Produces:

```ts
// store.ts
export type Seat =
  | { kind: 'you' }
  | { kind: 'route'; username: string; route: Cell[] }
  | { kind: 'house'; name: string; persona: PersonaKind };
export interface RunRecord {
  islandId: string; userId: string; username: string; practice: boolean;
  seats: Seat[];            // seat 0 is always { kind: 'you' }
  choices: Cell[];          // the player's squares so far, one per round they played
  finished: boolean; startedAt: number; finishedAt: number | null;
}
export interface RouteRecord {
  userId: string; username: string; route: Cell[];
  place: number; shared: boolean; gear: number; hearts: number;
  finishedAt: number; late: boolean;
}
export interface PlayerStats { streak: number; lastIslandId: string | null; runs: number; wins: number }
export interface GameStore {
  getRun(islandId: string, userId: string, practice: boolean): Promise<RunRecord | null>;
  saveRun(run: RunRecord): Promise<void>;
  addRoute(islandId: string, route: RouteRecord): Promise<boolean>;      // false, changing nothing, if this user already has one here
  recentRoutes(islandId: string, limit: number): Promise<RouteRecord[]>; // newest first
  routeCount(islandId: string): Promise<number>;
  leaderboard(islandId: string, limit: number): Promise<RouteRecord[]>;  // best first
  getRoute(islandId: string, userId: string): Promise<RouteRecord | null>;
  addLanding(islandId: string, cell: Cell): Promise<void>;
  landings(islandId: string): Promise<number[]>;                         // 49 counts
  getStats(userId: string): Promise<PlayerStats>;                        // zeros and null when unknown
  saveStats(userId: string, stats: PlayerStats): Promise<void>;
  getWinner(islandId: string): Promise<RouteRecord | null>;
  setWinner(islandId: string, winner: RouteRecord): Promise<boolean>;    // false if one is already recorded
  getPostIsland(postId: string): Promise<string | null>;
  setPostIsland(postId: string, islandId: string): Promise<void>;
}
export function boardScore(route: RouteRecord): number;  // lower is better; for a sorted set

// memoryStore.ts
export class MemoryStore implements GameStore {}

// storeContract.ts
export function describeStore(name: string, make: () => GameStore): void; // registers the contract tests with Vitest
```

- [ ] **Step 1: Write the failing test**

`memoryStore.test.ts` is one line: `describeStore('MemoryStore', () => new MemoryStore())`. The contract in `storeContract.ts`:

```ts
// getRun returns null when nothing is saved; saveRun then getRun returns an equal record; official and practice runs are kept apart
// what getRun returns is a copy: changing it does not change what is stored
// addRoute returns true the first time and false for the same user again, and the first record is kept
// recentRoutes returns newest first by finishedAt and respects the limit; routeCount counts them
// leaderboard order: place 1 before place 2; same place, more gear first; same gear, more hearts first; all level, earlier finishedAt first
// boardScore agrees with that order for these pairs: (place 1, gear 3) < (place 2, gear 9); (place 1, gear 9) < (place 1, gear 3); (gear 5, hearts 2) < (gear 5, hearts 1)
// getRoute finds a user's route and returns null for someone who has not played
// landings starts as 49 zeros; addLanding(id, 16) twice makes landings[16] 2
// getStats for an unknown user is { streak: 0, lastIslandId: null, runs: 0, wins: 0 }; saveStats then getStats round-trips
// getWinner is null at first; setWinner returns true, then false for a second call, and the first winner is kept
// getPostIsland is null at first; setPostIsland then getPostIsland returns the id
// islands are separate: a route added to one island does not appear on another
```

- [ ] **Step 2: Run it and confirm it fails**

Run: `npm test -- memoryStore`
Expected: FAIL, the modules do not exist.

- [ ] **Step 3: Implement the three files**

`boardScore` is `place * 1e6 - gear * 1e3 - hearts`; ties on the score are ordered by `finishedAt`, then `userId`. Gear and hearts stay far below 1000 and places below 100.

- [ ] **Step 4: Run the tests**

Run: `npm test && npm run typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/server/game/store.ts src/server/game/memoryStore.ts src/server/game/storeContract.ts src/server/game/memoryStore.test.ts
git commit -m "feat: add the game store interface and an in-memory store"
```

---

### Task 4: Choosing a lobby

**Files:**
- Create: `src/server/game/lobby.ts`
- Test: `src/server/game/lobby.test.ts`

**Interfaces:**
- Consumes: `Seat`, `RouteRecord` (Task 3), `Keyed` (Task 2), plan 1's `PersonaKind`.
- Produces:

```ts
export const HOUSE_NAMES: readonly string[];  // at least 30 distinct names, each starting 'House '
export function buildSeats(routes: readonly RouteRecord[], players: number, userId: string, keyed: Keyed): Seat[];
```

- [ ] **Step 1: Write the failing test**

```ts
// with no routes and players 24: 24 seats; seat 0 is { kind: 'you' }; the other 23 are house seats with 23 different names, all starting 'House '
// with 5 routes from other users: seats 1–5 are route seats carrying those usernames and routes; the remaining 18 are house seats
// with 40 routes: exactly 23 route seats, no username twice, and no house seats
// the user's own route is never seated, even when it is the only route
// the same routes, user and keyed function give the same seats; a different keyed function gives a different selection from 40 routes
// house personas are drawn 20% bold, 25% careful, 40% steady, 15% loose (within 10 points over 2000 house seats built with different keyed labels)
// players 1 gives just [{ kind: 'you' }]
```

- [ ] **Step 2: Run it and confirm it fails**

Run: `npm test -- lobby`
Expected: FAIL, `lobby.ts` does not exist.

- [ ] **Step 3: Implement `buildSeats`**

Drop the user's own route. Order the rest by `keyed('seat:' + route.userId)` and take the first `players - 1`. Fill what is left with house seats: names taken from `HOUSE_NAMES` in the order given by `keyed('house-name:' + index)`, personas from `keyed('house-persona:' + index) / 2 ** 32` against the same thresholds as plan 1's `makePersona` (0.2, 0.45, 0.85).

- [ ] **Step 4: Run the tests**

Run: `npm test && npm run typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/server/game/lobby.ts src/server/game/lobby.test.ts
git commit -m "feat: choose a run's opponents from recorded routes and house players"
```

---

### Task 5: Replaying a run

**Files:**
- Create: `src/server/game/replay.ts`
- Test: `src/server/game/replay.test.ts`

**Interfaces:**
- Consumes: `RunRecord`, `Seat` (Task 3), `DailyIsland`, `Keyed` (Task 2), plan 1's `newMatch`, `resolveRound`, `legalMoves`, `isStanding`, `houseChoice`, `PERSONAS`, `makeRng`.
- Produces:

```ts
export interface Replay {
  states: MatchState[];     // states[0] is the fresh match, then one per resolved round
  results: RoundResult[];
}
export function runKey(run: RunRecord): string;  // `${islandId}:${userId}:${practice ? 'practice' : 'official'}:${startedAt}`
export function replay(run: RunRecord, daily: DailyIsland, keyed: Keyed): Replay;
```

- [ ] **Step 1: Write the failing test**

Use `dailyIsland(keyedWith('test-secret'), '2026-12-01')` and hand-built runs.

```ts
// a run with no choices: states has 1 entry (round 0), results is empty
// the match has as many players as the run has seats (config.players is run.seats.length)
// after the player's landing choice: 1 result; every standing seat has a position
// a route seat stands on its recorded squares: seat with route [10, 11, 18, 24] is on 10 after landing and 11 after move 1
// a route seat whose route has ended but who is still standing keeps moving legally (a route of length 2 still yields a position after move 2)
// a route square that is not legal for that seat is replaced by a legal one rather than rejected
// replaying the same run twice gives deeply equal results (house choices do not change between requests)
// two runs that differ only in startedAt give different house landings (so a practice run is a fresh lobby)
// a choice that is illegal for the player throws IllegalMoveError
// once the player is out, the remaining rounds resolve without further choices: a run whose player goes out on move 1 ends with states[states.length - 1].round === 5
// a player still standing with 2 choices made: exactly 2 results, and the match is waiting on round 2
// with all 5 choices made the match is finished
```

- [ ] **Step 2: Run it and confirm it fails**

Run: `npm test -- replay`
Expected: FAIL, `replay.ts` does not exist.

- [ ] **Step 3: Implement `replay`**

Start from `newMatch(daily.island, { ...daily.config, players: run.seats.length })`. Loop while the match is unfinished and either the player is out or `run.choices` has an entry for this round. Per standing seat: the player uses `run.choices[round]`; a route seat uses `route[round]` when it exists and is in `legalMoves`, otherwise `houseChoice` with `PERSONAS.steady`; a house seat uses `houseChoice` with its persona. Each `houseChoice` call gets its own `makeRng(keyed('move:' + runKey(run) + ':' + round + ':' + seat))`.

- [ ] **Step 4: Run the tests**

Run: `npm test && npm run typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/server/game/replay.ts src/server/game/replay.test.ts
git commit -m "feat: rebuild a match from a stored run"
```

---

### Task 6: Opening a run and moving

**Files:**
- Create: `src/server/game/service.ts`
- Test: `src/server/game/service.test.ts`

**Interfaces:**
- Consumes: everything above.
- Produces:

```ts
export interface Session { userId: string; username: string; now: number }
export interface SeatName { name: string; house: boolean }
export interface RunOutcome { place: number; shared: boolean; players: number; gear: number; hearts: number; winners: number[] } // winners are seats
export interface RunSnapshot {
  island: { id: string; number: number; name: string; twist: TwistId };
  practice: boolean;
  seats: SeatName[];        // seat 0 is the player, under their own username
  board: BoardView;
  rounds: RoundView[];      // one per resolved round, oldest first
  outcome: RunOutcome | null; // null until the match is finished
}
export class RunStateError extends Error {}  // the request does not fit the run: finished, wrong round, practice not allowed yet
export class GameService {
  constructor(store: GameStore, secret: string);
  open(session: Session, islandId: string, practice?: boolean): Promise<RunSnapshot>;
  move(session: Session, islandId: string, round: number, cell: Cell, practice?: boolean): Promise<RunSnapshot>;
}
```

- [ ] **Step 1: Write the failing test**

Each test uses a new `MemoryStore` and `new GameService(store, 'test-secret')`. A helper `playOut(service, session, islandId)` opens a run and moves to the first legal square each round until `outcome` is set.

```ts
// open creates a run: board.round 0, rounds [], outcome null, 24 seats, seats[0] is { name: session.username, house: false }
// with an empty store all 23 opponents are house: true and named 'House ...'
// open twice returns equal snapshots and the stored run's seats and startedAt do not change (the lobby is fixed)
// move(session, id, 0, cell) returns board.round 1 and one RoundView for round 0
// move with the wrong round number (a repeat of round 0 after it was played, or round 2 while on round 1) throws RunStateError and the stored run is unchanged
// move to an illegal square throws IllegalMoveError and the stored run is unchanged
// move on a finished run throws RunStateError
// a full run: outcome is set, board.finished is true, outcome.players is 24, and outcome.place matches the player's place in standings
// finishing an official run: store.getRoute has the player's route with their choices, place, gear and hearts; store.landings has 1 on their landing square; routeCount is 1
// a second player's lobby contains the first player's username as a non-house seat, and that seat lands on the first player's landing square
// a player who goes out early: the snapshot after that move has outcome set, the run is finished, and their stored route is as long as the rounds they played
// stats: first finished run gives { streak: 1, runs: 1 }; the next day's run gives streak 2; a run two days later gives streak 1; a win adds 1 to wins
// late: a run finished at or after closesAt(islandId) is stored with late true; before it, late false
// practice before the official run is finished throws RunStateError
// practice after it: a new run with practice true whose house landings differ from the official run's; finishing it adds no route, no landing and no stats
// opening practice again after a finished practice run starts a new one (different startedAt); opening it while unfinished resumes it
// the opening player's own recorded route is never a seat in their practice run
// an unknown island id format throws an Error
```

- [ ] **Step 2: Run it and confirm it fails**

Run: `npm test -- service`
Expected: FAIL, `service.ts` does not exist.

- [ ] **Step 3: Implement `open` and `move`**

`open`: load the run. If there is none (or, for practice, the stored one is finished), build one with `buildSeats(await store.recentRoutes(islandId, 60), config.players, userId, lobbyKeyed)`, where `lobbyKeyed(label)` is `keyedWith(secret)('lobby:' + runKey(run) + ':' + label)`, and save it. Return the snapshot from `replay`.

`move`: load the run; reject if missing, finished, or `round` is not `run.choices.length`. Replay with the new choice appended (this is where an illegal square throws). Save the run only after the replay succeeds. If the match is now finished, set `finished` and `finishedAt`; for an official run also `addRoute`, `addLanding` and update stats, in that order.

Streak: `lastIslandId` equal to this island leaves it unchanged; equal to the previous day's id adds 1; anything else sets it to 1.

- [ ] **Step 4: Run the tests**

Run: `npm test && npm run typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/server/game/service.ts src/server/game/service.test.ts
git commit -m "feat: open a daily run and play it one move at a time"
```

---

### Task 7: Results and closing a day

**Files:**
- Modify: `src/server/game/service.ts`
- Test: `src/server/game/results.test.ts`

**Interfaces:**
- Produces (new methods on `GameService`):

```ts
export interface IslandResults {
  island: { id: string; number: number; name: string; twist: TwistId };
  played: number;                       // routes recorded on this island
  leaderboard: RouteRecord[];           // top 20, without the route field's squares (route is [])
  yours: RouteRecord | null;            // with the player's own route
  landings: number[] | null;            // 49 counts, only once the player has finished their official run
  winner: { username: string; gear: number } | null; // the recorded winner once the day is closed
  stats: PlayerStats;
}
results(session: Session, islandId: string): Promise<IslandResults>;
closeIsland(islandId: string, now: number): Promise<RouteRecord | null>;
```

- [ ] **Step 1: Write the failing test**

```ts
// results before the player has played: yours null, landings null, played counts other players' routes, leaderboard is still returned
// results after playing: yours has the player's route squares; landings has 49 numbers summing to played
// no leaderboard entry exposes another player's route squares (every route is [])
// leaderboard has at most 20 entries, best first
// closeIsland before closesAt(islandId) throws RunStateError and records nothing
// closeIsland after it records the best on-time route and returns it; a second call returns the same winner without changing it
// a late route that would rank first does not become the winner, before or after closing
// closeIsland on an island nobody played returns null and records nothing, so it can be called again later
// results.winner is null until closed, then { username, gear } of the recorded winner
```

- [ ] **Step 2: Run it and confirm it fails**

Run: `npm test -- results`
Expected: FAIL, `results` is not a function.

- [ ] **Step 3: Implement `results` and `closeIsland`**

The winner is the first entry of `leaderboard(islandId, 100)` with `late` false.

- [ ] **Step 4: Run the tests**

Run: `npm test && npm run typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/server/game/service.ts src/server/game/results.test.ts
git commit -m "feat: add island results and closing a day"
```

---

### Task 8: A whole day, end to end

**Files:**
- Test: `src/server/game/day.test.ts`

**Interfaces:**
- Consumes: `GameService`, `MemoryStore`, plan 1's `houseChoice` is not used here; players move by picking from `board.legal`.

- [ ] **Step 1: Write the test**

One scripted day on island `2026-12-03` (heavy-drop), 30 players, each choosing from `board.legal` with a seeded `makeRng`:

```ts
// every player finishes; store.routeCount is 30
// from the 24th player on, every opponent seat is house: false
// nobody ever meets themselves; no snapshot has two seats with the same name
// every snapshot, serialised, contains none of: "seed", "crateSeed", "route", "persona"
// no snapshot's board.crates holds a crate more than one round ahead of board.round
// the leaderboard's first entry has place 1, and its order matches boardScore
// landings sums to 30
// replaying the first player's stored run after all 30 have played gives the same outcome they were shown (later players do not change earlier results)
// closeIsland after the day records a winner who appears in the leaderboard
// the whole day runs in under 5 seconds
```

- [ ] **Step 2: Run it**

Run: `npm test -- day`
Expected: PASS if Tasks 1–7 are right. Any failure is a defect in an earlier task: fix it there, with a test in that task's file that fails first.

- [ ] **Step 3: Run the whole suite**

Run: `npm test && npm run typecheck`
Expected: every test passes, no type errors.

- [ ] **Step 4: Commit**

```bash
git add src/server/game/day.test.ts
git commit -m "test: play a whole day through the game service"
```

---

## Changes after the final review (2026-11-28)

The plan above is as written. These changed when the finished branch was reviewed:

- `GameStore.createRun(run): Promise<boolean>` (first wins; a finished practice run may be replaced) and `GameStore.saveRun(run, expectedChoices): Promise<boolean>` (refused unless the stored run has the same `startedAt` and exactly that many choices). These stop two requests at once from building two lobbies or playing one round twice.
- `GameStore.addRoute` also counts the landing square, as one step. `addLanding` is gone.
- `GameStore.pinIslandRules(islandId, rules): Promise<IslandRules>`: an island keeps the twist and numbers it was first opened with. `dailyRules(islandId)` gives today's rules; `dailyIsland(keyed, islandId, rules?)` takes the pinned ones.
- `RunRecord.outcome` is stored at finish and served from then on. `RunOutcome` and `IslandRules` are defined in `store.ts`.
- `PlayerStats.lastIslandId` is now `lastPlayedOn`: the streak counts consecutive calendar days played.
- `open` records a finished official run that has no route, so a finish that failed halfway repairs itself.
- `open`, `move` and `results` refuse a visitor with no user id, and an island whose day has not started (`opensAt`).

Carried into the Devvit adapter plan:

- The Redis store must pass `describeStore`. `createRun`, `saveRun` and `addRoute` need a transaction or a set-if-absent gate; confirm Devvit's `watch`/`multi`/`exec` and `hSetNX` in the scaffold first.
- Leaderboard: a sorted set scored by `boardScore`, with the member `zero-padded finishedAt + ':' + userId` so ties order the same way.
- Take the island from the post (`getPostIsland`), never from the client. Reject logged-out visitors before calling the service.
- The client plan adds the winner's route to the finished-run view.
