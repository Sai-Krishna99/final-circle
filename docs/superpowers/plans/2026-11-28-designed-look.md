# Designed Look Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the plain screens with the approved survey-map look: start card, game screen with motion and first-run coaching, and result screen.

**Architecture:** Everything that decides what is drawn is a pure function in `src/client` (terrain, per-square model, pin matching, copy) and is written test-first. React components only lay those values out. One stylesheet holds the identity as CSS variables, light and dark. The server gains one field (`coach`). No game rule changes.

**Tech Stack:** React 19, plain CSS in `src/client/index.css` (Tailwind stays for its reset), `@fontsource/barlow` and `@fontsource/barlow-condensed` bundled, Vitest with `renderToStaticMarkup` for smoke tests, `tsx` for a local preview server.

**Spec:** `docs/superpowers/specs/2026-11-28-final-circle-design.md` (sections 8 and 10). Approved mock: https://claude.ai/artifact/B9mj3sbSxJhy29GgTsAhXE

## Global Constraints

- No scrolling inside the post at phone size (390 wide, 640 to 844 tall). The map side is derived from both viewport width and height.
- Works in light and dark (`prefers-color-scheme`). Text contrast 4.5:1.
- All assets bundled: no request to an outside host from the client.
- Nothing mocked: a control appears only if it works. The winner's route and the result comment are not in this plan, so their buttons are not drawn.
- House players stay labelled as house players.
- The client never decides an outcome. Pins are anonymous: they are placed from the per-square counts the server already sends.
- Coaching appears on a player's first official run only.
- Never run `devvit publish`.

## Review Focus

- A reload mid-run (no previous board): pins must appear in place with no animation and no crash.
- The player going out early: the snapshot jumps several rounds to finished; the result must explain the round they went out.
- Fog twist: `strongestOther` is null on occupied squares; intel and labels must not print "null" or claim a verdict.
- Double drop: two crates on one move, possibly on one square.
- A leaderboard with one row, and results that failed to load (`results === null`).

---

### Task 1: `coach` flag on the run

**Files:** Modify `src/shared/protocol.ts`, `src/server/game/service.ts`. Test `src/server/game/service.test.ts`.

**Interfaces:** Produces `RunSnapshot.coach: boolean`: true for an official run by a player whose stats show no finished official run.

- [ ] Tests: `coach` is true on a first official run (open and after a move), false once the player has finished any official run (next island), false on practice runs.
- [ ] Implement in `open` and `move` with `store.getStats` (skipped for practice runs).
- [ ] `npm test`, commit `feat: tell the screen when to coach a first run`.

### Task 2: What the map draws

**Files:** Create `src/client/terrain.ts`, `src/client/boardModel.ts`, `src/client/pins.ts` and a test beside each.

**Interfaces (all positions are percent of the map side):**

```ts
// terrain.ts
export interface Ring { left: number; top: number; width: number; height: number; turn: number; band: 1 | 2 | 3 | null; index: boolean }
export function terrain(seed: string, summit: Cell | null): Ring[];
// boardModel.ts
export interface CellModel { cell: Cell; label: string; x: number; y: number; storm: boolean; stormNew: boolean; legal: boolean; selected: boolean; last: boolean; ground: number; crateNow: number | null; crateNext: number | null; others: number; strongest: number | null; stronger: boolean }
export function centre(cell: Cell): { x: number; y: number };
export function cellModels(board: BoardView, selected: Cell | null, previousZone: number | null): CellModel[];
export function bearing(from: Cell, to: Cell): { length: number; angle: number } | null;
// pins.ts
export interface Pin { id: number; cell: Cell; gone: boolean }
export function othersOn(board: BoardView): number[];
export function nextPins(previous: Pin[], board: BoardView): Pin[];
export function pinSpot(index: number, count: number, besideYou: boolean): { dx: number; dy: number };
```

- [ ] `terrain` tests: same seed gives the same rings; two seeds differ; the filled bands are centred on the summit square; a null summit still returns rings.
- [ ] `cellModels` tests: storm is distance beyond the zone; `stormNew` only for squares inside the previous zone; legal and selected flags; crate gear summed when two crates share a square; `others` leaves the viewer out; `stronger` only when `strongest` exceeds the viewer's gear; fog leaves `strongest` null.
- [ ] `bearing` tests: null for the same square; 0 degrees east, 90 south, 45 south-east with length in percent.
- [ ] `nextPins` tests: a fresh board makes one pin per other player; after a round every surviving pin keeps its id and moves at most one square when a matching exists; counts per square equal `othersOn`; players who went out stay as `gone` on their old square and are dropped the round after; a jump of several rounds still ends with the right counts.
- [ ] Implement, `npm test`, commit `feat: model the map, squares and pins for the designed look`.

### Task 3: The words

**Files:** Modify `src/client/copy.ts`, `src/client/copy.test.ts`.

**Interfaces:**

```ts
export function briefing(board: BoardView): string[];
export function squareIntel(board: BoardView, cell: Cell): { title: string; gear: string; crowd: string };
export function whyLine(snapshot: RunSnapshot): string;
export function nextTimeLine(snapshot: RunSnapshot): string;
export function nextIslandIn(now: number): string;
export function playLabel(card: StartCard): string;
export function leaderLine(row: BoardRow): string;
```

- [ ] Tests, with the exact sentences: briefing names this move's crate, the next crate and the storm; intel covers crate square, empty square, last square, stronger, level, weaker and fog; `whyLine` covers a win, a joint win, going out on a named round to a named player, losing a heart on the last square, and finishing unhurt behind the winner; `nextTimeLine` names the biggest crate the player did not take and how far away they were, else the square where they lost a heart, else suggests a practice run; `nextIslandIn` formats hours and minutes to the next 00:00 UTC; `playLabel` covers logged out, finished, in progress and new; `leaderLine` pluralises hearts and marks late runs.
- [ ] Implement, `npm test`, commit `feat: write the briefing, square intel and result explanations`.

### Task 4: Identity and the game screen

**Files:** Modify `package.json`, `vitest.config.ts`, `src/client/index.css`, `src/client/game.tsx`, `src/client/components/Board.tsx`, `src/client/components/RoundCard.tsx`. Create `src/client/components/IslandMap.tsx`, `icons.tsx`, `Tracker.tsx`, `MoveCard.tsx`, `GameScreen.tsx`, `src/client/screens.test.tsx`.

**Interfaces:** `GameScreen` takes `{ snapshot, previous, selected, busy, error, onSelect, onConfirm }` and holds no state except the pins. `IslandMap` takes `{ seed, summit, children }`.

- [ ] Add the fonts and `tsx`; let Vitest run `*.test.tsx`.
- [ ] Smoke tests (failing first): `GameScreen` renders a landing board, a mid-run board with a selection, and a board after a round, without throwing; the markup contains the island name, the round label, the action label, 49 square buttons, the coaching line only when `coach` is true, and "House" on house rows.
- [ ] Stylesheet: the tokens and classes from the mock, sized from `--side: min(100vw - 40px, 100dvh - 392px, 420px)`; motion for pins, storm, crate and clash; `prefers-reduced-motion` turns it off.
- [ ] Components, then `game.tsx` keeps the previous snapshot for motion and swaps to the result when finished.
- [ ] `npm test && npm run typecheck && npm run lint && npm run build`, commit `feat: draw the game screen as a survey map`.

### Task 5: Result screen

**Files:** Create `src/client/components/ResultScreen.tsx`. Delete `src/client/components/ResultCard.tsx`. Modify `src/client/game.tsx`, `src/client/screens.test.tsx`.

- [ ] Smoke tests: place, gear and hearts; the why and next-time lines; the route toggle and, only when landings are present, the landings toggle; leaderboard rows with the player's row marked; practice button; no crash when `results` is null.
- [ ] Implement with the small map (route legs from `bearing`, landings as counted dots), streak and next-island countdown.
- [ ] Checks, commit `feat: explain the result on the map`.

### Task 6: Start card

**Files:** Create `src/client/components/StartCardView.tsx`. Modify `src/client/splash.tsx`, `src/client/screens.test.tsx`.

- [ ] Smoke tests: island number, name, twist, played count, yesterday's winner when present, streak only above one day, and the four button states.
- [ ] Implement: hero map from `terrain(island.id, null)`, facts row, two columns from 560px wide.
- [ ] Checks, commit `feat: draw the start card as a map sheet`.

### Task 7: Local preview and fit

**Files:** Create `tools/preview.ts`. Modify `package.json` (`preview` script).

- [ ] `tools/preview.ts`: serve `dist/client` and mount `createGameApi` over `MemoryStore` with a fixed session and a few finished runs by other names.
- [ ] Play a full run in a browser at 390x844, 390x640 and desktop width, light and dark. Fix what does not fit.
- [ ] Commit `chore: add a local preview of the game screens`.

---

## Changes after the final review

The whole-branch review (2026-11-28) found no Critical, three Important and seventeen Minor items. What changed, and what the next plan inherits:

**Fixed, each test-first**

- The card under the map is a wrapping column: a line that does not fit is dropped whole, last line first. Order is headline, crate report, players, look-ahead, coaching. Below 776px tall the map gives the card about 205px.
- A shared place reads as a small "Joint" above the ordinal, and the leaderboard never lists more than five rows (the player's own row always among them), so the result fits from 640px tall.
- The core rule is taught on the landing card; later cards carry a shorter reminder. `coachLine(board, choosing)` is unit tested.
- A finished result still shows when the leaderboard fails to load (`resultsFor`).
- Wording: a win on hearts says so; advice is not given for a heart lost on the last square, and never mentions the ▲ number under fog; the missed-crate distance is measured from the square the player stood on when the move began; "won the previous island".
- The knoll is placed away from the summit, so a central last square keeps its bands.
- `IslandSummary.lastSquare` exists and the start card shows the island's own map with the real last square in view.
- Map text has a floor of 9.5px.
- After the owner's check on Reddit: first-run players keep the map key from 700px tall; ▲ numbers at full strength; gear lost to the storm is dimmed; route stops on one square sit side by side (`sideBySide`); an unclaimed crate reads "The storm has it now."

**Decided, not built**

- The winner's route and the result comment stay out until the Reddit-layer plan (spec 8.5 and 8.6 are unmet until then).
- The theme follows the device, because the web view exposes nothing else.
- Fit was measured by hand in Chrome at 390x640, 700, 741, 776, 844 and 360x640. There is no automated fit check.

**Left for a later plan**

- The practice marker can be cut short at 360 wide or with a long twist name.
- `100dvh` has no `vh` fallback.
- Square labels for screen readers omit gear, crate and players; the move card is not a live region; the result toggles are 34px tall.
- Heart slots read the twist's default rules, not the island's pinned rules.
- On a practice result the highlighted landing is the practice landing.
- A player who goes out never sees the list of players for that round, only the reason.
- Behaviour on a real phone web view (expanded height, `dvh`, inline height) is unverified.
