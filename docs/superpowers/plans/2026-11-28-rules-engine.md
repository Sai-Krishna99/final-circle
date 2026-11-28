# Final Circle Rules Engine Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A pure TypeScript library that builds a daily island from a seed, resolves a match one round at a time, ranks the players and plays the house players, with tests.

**Architecture:** Plain functions over plain JSON state, under `src/shared/engine/`. No function mutates its input and nothing reads the clock or `Math.random`, so the same seed and choices always give the same result. The Devvit server and client (later plans) import this folder unchanged.

**Tech Stack:** TypeScript (strict), Vitest, npm, Node 22 or newer.

**Spec:** `docs/superpowers/specs/2026-11-28-final-circle-design.md` (sections 5, 6 and 7 are the rules this plan implements).

This is plan 1 of several. The Devvit app (server, client, Reddit layer) gets its own plans once the scaffold exists, because its file layout comes from Reddit's template.

## Global Constraints

- Every rule number lives in `config.ts`. No other file hard-codes 24 players, 2 hearts, crate sizes, zone sizes or gear weights.
- No platform imports, no `Date`, no `Math.random`. Randomness comes only from an `Rng` passed in.
- All state is plain JSON: numbers, strings, booleans, arrays and plain objects. No `Map`, `Set`, class instances, `undefined` fields or `Infinity`.
- No function mutates its arguments.
- The engine must work for any player count of 1 or more, not only 24. Tests use small matches.
- Test-first for every task: write the test, watch it fail, then implement.
- Conventional commit messages with no author or co-author lines.
- Do not edit anything under `spike/`, and do not edit `README.md`.
- Squares are numbered 0–48, left to right then top to bottom. Column = `cell % 7`, row = `floor(cell / 7)`. Labels run `A1` (cell 0) to `G7` (cell 48).

## Review Focus

1. **A choice list that does not match the players** (wrong length, `null` for a standing player, a square for a player who is already out): the round must be rejected for the first two and the out player's entry ignored, never half-applied. Tested in Task 5.
2. **State that has been through `JSON.stringify` and back**, which is how the server will store it: resolving from the parsed copy must give an identical result. Tested in Task 5.
3. **Everyone level at the end**, for example all on 0 gear on the last square: all share 1st place and nobody is ranked by player number. Tested in Task 6.
4. **A last square in a corner of the inner 3×3**, where part of the outer ring falls off the board: every crate must still land on the board, on its ring, 3 or more squares from the one before. Tested in Task 3 across 300 seeds.
5. **A crowded tie on a small prize**, for example five players on 2 gear: each gets 1 and the square is emptied, so more gear is handed out than was there. That is intended and must not be "fixed". Tested in Task 5.

---

## File Structure

| File | Responsibility |
|---|---|
| `package.json`, `tsconfig.json` | Scripts `test` (`vitest run`) and `typecheck` (`tsc --noEmit`); strict TypeScript, ES modules. |
| `src/shared/engine/grid.ts` | Square numbering, labels, distance, reachable squares. |
| `src/shared/engine/rng.ts` | Seeded random numbers and text-to-seed hashing. |
| `src/shared/engine/config.ts` | `GameConfig`, the default numbers, the daily twists. |
| `src/shared/engine/island.ts` | Building an island from a seed; zone test. |
| `src/shared/engine/match.ts` | Match state, legal moves, resolving one round. |
| `src/shared/engine/standings.ts` | Ranking with shared places. |
| `src/shared/engine/house.ts` | House player temperaments and move choice. |
| `src/shared/engine/sim.ts` | Running whole matches of house players; balance report. |
| `src/shared/engine/testing.ts` | Hand-built islands and states for tests. |
| `src/shared/engine/index.ts` | Re-exports everything public. |
| `src/shared/engine/*.test.ts` | One test file per source file. |

---

### Task 1: Project setup, grid and random numbers

**Files:**
- Create: `package.json`, `tsconfig.json`, `src/shared/engine/grid.ts`, `src/shared/engine/rng.ts`
- Test: `src/shared/engine/grid.test.ts`, `src/shared/engine/rng.test.ts`

**Interfaces:**
- Produces:
  - `SIZE = 7`, `CELL_COUNT = 49`, `type Cell = number`
  - `colOf(cell: Cell): number`, `rowOf(cell: Cell): number`, `cellAt(col: number, row: number): Cell`
  - `cellLabel(cell: Cell): string`
  - `distance(a: Cell, b: Cell): number` (diagonals count as one)
  - `reachable(cell: Cell): Cell[]` (the square itself plus on-board neighbours, ascending)
  - `type Rng = () => number`, `makeRng(seed: number): Rng`, `seedFromText(text: string): number`, `pick<T>(rng: Rng, items: readonly T[]): T`

- [ ] **Step 1: Create `package.json` and `tsconfig.json`**

`package.json`: `"name": "final-circle"`, `"private": true`, `"type": "module"`, scripts `"test": "vitest run"` and `"typecheck": "tsc --noEmit"`. Then run `npm install -D typescript vitest`.

`tsconfig.json`: `strict`, `module: "ESNext"`, `moduleResolution: "Bundler"`, `target: "ES2022"`, `noEmit`, `include: ["src"]`.

- [ ] **Step 2: Write the failing tests**

```ts
// grid.test.ts
expect(cellLabel(0)).toBe('A1'); expect(cellLabel(8)).toBe('B2'); expect(cellLabel(48)).toBe('G7');
expect(cellAt(3, 2)).toBe(17); expect(colOf(17)).toBe(3); expect(rowOf(17)).toBe(2);
expect(distance(0, 48)).toBe(6); expect(distance(0, 8)).toBe(1); expect(distance(24, 24)).toBe(0); expect(distance(0, 6)).toBe(6);
expect(reachable(0)).toEqual([0, 1, 7, 8]);
expect(reachable(3)).toHaveLength(6);
expect(reachable(24)).toEqual([16, 17, 18, 23, 24, 25, 30, 31, 32]);

// rng.test.ts
const a = makeRng(42), b = makeRng(42);
expect([a(), a(), a()]).toEqual([b(), b(), b()]);
expect(makeRng(1)()).not.toBe(makeRng(2)());
// 1000 draws from makeRng(7) are all >= 0 and < 1
expect(seedFromText('')).toBe(2166136261);
expect(seedFromText('a')).toBe(3826002220);
expect(seedFromText('2026-12-01')).not.toBe(seedFromText('2026-12-02'));
// pick(makeRng(3), ['x']) is 'x'; pick never returns undefined over 100 draws from a 5-item list
```

- [ ] **Step 3: Run the tests and confirm they fail**

Run: `npm test`
Expected: FAIL, the modules do not exist.

- [ ] **Step 4: Implement `grid.ts` and `rng.ts`**

`makeRng` is mulberry32 and `seedFromText` is 32-bit FNV-1a, exactly:

```ts
export function makeRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function seedFromText(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}
```

- [ ] **Step 5: Run the tests and type check**

Run: `npm test && npm run typecheck`
Expected: all pass, no type errors.

- [ ] **Step 6: Commit**

```bash
git add package.json package-lock.json tsconfig.json src/shared/engine
git commit -m "feat: add engine grid and seeded random numbers"
```

---

### Task 2: Configuration and twists

**Files:**
- Create: `src/shared/engine/config.ts`
- Test: `src/shared/engine/config.test.ts`

**Interfaces:**
- Produces:

```ts
export const ROUNDS = 5;      // Landing, Move 1, Move 2, Move 3, Last square
export const LAST_ROUND = 4;
export interface GameConfig {
  players: number;
  hearts: number;
  zone: readonly number[];                              // furthest allowed distance from the last square, per round
  groundGearWeights: readonly [number, number, number]; // chance a square holds 0, 1, 2 gear
  crates: readonly (readonly number[])[];               // gear of each crate landing on Move 1, 2, 3
  crateSpacing: number;
  fog: boolean;                                         // hide opponents' gear from the player's view
}
export const DEFAULT_CONFIG: GameConfig;
export type TwistId = 'none' | 'rich-island' | 'heavy-drop' | 'three-hearts' | 'double-drop' | 'fog';
export const TWIST_IDS: readonly TwistId[];             // in the order above
export function configFor(twist: TwistId): GameConfig;
```

- [ ] **Step 1: Write the failing test**

```ts
expect(DEFAULT_CONFIG).toEqual({ players: 24, hearts: 2, zone: [99, 3, 2, 1, 0], groundGearWeights: [0.3, 0.45, 0.25], crates: [[3], [4], [5]], crateSpacing: 3, fog: false });
expect(configFor('none')).toEqual(DEFAULT_CONFIG);
expect(configFor('rich-island').groundGearWeights).toEqual([0.1, 0.5, 0.4]);
expect(configFor('heavy-drop').crates).toEqual([[3], [4], [8]]);
expect(configFor('three-hearts').hearts).toBe(3);
expect(configFor('double-drop').crates).toEqual([[3], [4, 4], [5]]);
expect(configFor('fog').fog).toBe(true);
expect(TWIST_IDS).toHaveLength(6);
// every twist differs from the default in exactly one field, and configFor never returns the DEFAULT_CONFIG object itself
// each groundGearWeights sums to 1 within 1e-9
```

- [ ] **Step 2: Run it and confirm it fails**

Run: `npm test -- config`
Expected: FAIL, `config.ts` does not exist.

- [ ] **Step 3: Implement `config.ts`** with the values in the test.

- [ ] **Step 4: Run the tests**

Run: `npm test && npm run typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/shared/engine/config.ts src/shared/engine/config.test.ts
git commit -m "feat: add game configuration and daily twists"
```

---

### Task 3: Islands

**Files:**
- Create: `src/shared/engine/island.ts`
- Test: `src/shared/engine/island.test.ts`

**Interfaces:**
- Consumes: Task 1 (`Cell`, `distance`, `makeRng`, `pick`), Task 2 (`GameConfig`).
- Produces:

```ts
export interface Crate { round: number; cell: Cell; gear: number }
export interface Island { seed: number; lastSquare: Cell; ground: number[]; crates: Crate[] }
export function makeIsland(seed: number, config: GameConfig): Island;
export function inZone(island: Island, config: GameConfig, cell: Cell, round: number): boolean;
```

- [ ] **Step 1: Write the failing test**

For every seed from 1 to 300 with `DEFAULT_CONFIG`:

```ts
const island = makeIsland(seed, DEFAULT_CONFIG);
expect([2, 3, 4]).toContain(colOf(island.lastSquare)); expect([2, 3, 4]).toContain(rowOf(island.lastSquare));
expect(island.ground).toHaveLength(49); expect(island.ground[island.lastSquare]).toBe(0);
expect(island.ground.every(g => g === 0 || g === 1 || g === 2)).toBe(true);
expect(island.crates.map(c => c.round)).toEqual([1, 2, 3]);
expect(island.crates.map(c => c.gear)).toEqual([3, 4, 5]);
island.crates.forEach(c => expect(distance(c.cell, island.lastSquare)).toBe(DEFAULT_CONFIG.zone[c.round]));
expect(distance(island.crates[0].cell, island.crates[1].cell)).toBeGreaterThanOrEqual(3);
expect(distance(island.crates[1].cell, island.crates[2].cell)).toBeGreaterThanOrEqual(3);
```

Also:

```ts
expect(makeIsland(7, DEFAULT_CONFIG)).toEqual(makeIsland(7, DEFAULT_CONFIG));
expect(makeIsland(7, DEFAULT_CONFIG)).not.toEqual(makeIsland(8, DEFAULT_CONFIG));
// across seeds 1..300 the share of squares with 0 gear is between 0.26 and 0.36
// double-drop: crates.map(c => c.round) is [1, 2, 2, 3], all four on different squares, the two round-2 crates 3 or more apart
// inZone(island, cfg, island.lastSquare, 4) is true; a square at distance 1 is false for round 4 and true for round 3; any square is true for round 0
```

- [ ] **Step 2: Run it and confirm it fails**

Run: `npm test -- island`
Expected: FAIL, `island.ts` does not exist.

- [ ] **Step 3: Implement `makeIsland` and `inZone`**

Draw in this order from `makeRng(seed)`: the last square (column then row, each from 2–4), then the ground gear for cells 0–48 in order (one draw each, compared against the cumulative weights; the last square is then set to 0), then the crates. For each crate in round order: the candidates are the squares at distance exactly `config.zone[round]` from the last square that hold no crate. If a crate has already been placed, keep only candidates at least `config.crateSpacing` from the most recently placed crate; if none qualify, keep the candidates furthest from it. `pick` one.

- [ ] **Step 4: Run the tests**

Run: `npm test && npm run typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/shared/engine/island.ts src/shared/engine/island.test.ts
git commit -m "feat: generate islands from a seed"
```

---

### Task 4: Match state and legal moves

**Files:**
- Create: `src/shared/engine/match.ts`, `src/shared/engine/testing.ts`
- Test: `src/shared/engine/match.test.ts`

**Interfaces:**
- Consumes: Tasks 1–3.
- Produces:

```ts
export interface MatchState {
  island: Island;
  config: GameConfig;
  round: number;        // the next round to resolve, 0–5; 5 means finished
  position: Cell[];     // -1 before landing
  gear: number[];
  hearts: number[];
  outRound: number[];   // the round a player went out, -1 while standing
  ground: number[];     // gear on each square now
}
export function newMatch(island: Island, config: GameConfig): MatchState;
export function isStanding(state: MatchState, player: number): boolean;
export function legalMoves(state: MatchState, player: number): Cell[];

// testing.ts
export function flatIsland(ground?: Record<number, number>, crates?: Crate[], lastSquare?: Cell): Island; // seed 0, all squares 0 except those given, lastSquare defaults to 24
export function smallConfig(players: number, overrides?: Partial<GameConfig>): GameConfig;               // DEFAULT_CONFIG with that player count
```

- [ ] **Step 1: Write the failing test**

```ts
const state = newMatch(flatIsland({ 10: 2 }), smallConfig(3));
expect(state.round).toBe(0); expect(state.position).toEqual([-1, -1, -1]); expect(state.gear).toEqual([0, 0, 0]);
expect(state.hearts).toEqual([2, 2, 2]); expect(state.outRound).toEqual([-1, -1, -1]); expect(state.ground[10]).toBe(2);
expect(state.ground).not.toBe(state.island.ground);           // a copy
expect(legalMoves(state, 0)).toHaveLength(49);                 // landing: anywhere
// hand-built states (spread a newMatch result and override round and position), last square 24:
// round 1, player on 0 (A1): legalMoves is [0, 1, 7, 8]
// round 2, player on 8 (B2): legalMoves is [8, 9, 15, 16]
// round 2, player on 0 (A1): legalMoves is [8]
// round 3, player on 16 (C3): legalMoves is [16, 17, 23, 24]
// round 4, any standing player: legalMoves is [24]
// a player with outRound 1: legalMoves is [] and isStanding is false
// round 5: legalMoves is [] for everyone
```

- [ ] **Step 2: Run it and confirm it fails**

Run: `npm test -- match`
Expected: FAIL, `match.ts` does not exist.

- [ ] **Step 3: Implement `newMatch`, `isStanding`, `legalMoves` and the two test helpers**

`legalMoves`: round 0 gives all 49 squares; rounds 1–3 give `reachable(position)` filtered by `inZone` for that round; round 4 gives only the last square.

- [ ] **Step 4: Run the tests**

Run: `npm test && npm run typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/shared/engine/match.ts src/shared/engine/testing.ts src/shared/engine/match.test.ts
git commit -m "feat: add match state and legal moves"
```

---

### Task 5: Resolving a round

**Files:**
- Modify: `src/shared/engine/match.ts`
- Test: `src/shared/engine/resolve.test.ts`

**Interfaces:**
- Consumes: Task 4.
- Produces:

```ts
export interface SquareResult {
  cell: Cell;
  players: number[];     // ascending
  gearBefore: number[];  // same order as players
  prize: number;         // gear on the square as the round resolved, crates included
  takers: number[];      // who gained gear here
  share: number;         // gear each taker gained
  hurt: number[];        // who lost a heart here
}
export interface RoundResult { round: number; squares: SquareResult[]; state: MatchState } // squares ascending by cell, occupied squares only
export class IllegalMoveError extends Error {}
export function resolveRound(state: MatchState, choices: readonly (Cell | null)[]): RoundResult;
```

- [ ] **Step 1: Write the failing tests**

Each test starts from `newMatch(flatIsland(...), smallConfig(n))` and plays rounds with `resolveRound`.

```ts
// alone: ground {10: 2}, 2 players, choices [10, 30]
//   state.gear [2, 0], state.ground[10] 0, hearts [2, 2], round 1
//   squares[0] equals { cell: 10, players: [0], gearBefore: [0], prize: 2, takers: [0], share: 2, hurt: [] }
// one strongest: ground {16: 2, 17: 1}, 2 players; land [16, 18], then both move to 17
//   gear [3, 0], hearts [2, 1], square 17 has takers [0], share 1, hurt [1]
// tie splits, rounded up: ground {10: 2}, 3 players all land on 10 => gear [1, 1, 1], ground[10] 0, hearts [2, 2, 2], takers [0, 1, 2], share 1
// tie on a small prize: ground {10: 2}, 5 players all land on 10 => gear [1, 1, 1, 1, 1], ground[10] 0
// tie with a weaker player present: ground {16: 2, 18: 2, 17: 3}, 3 players; land [16, 18, 10], then all move to 17
//   gear [4, 4, 0], hearts [2, 2, 1], takers [0, 1], share 2, hurt [2]
// nothing to split: 2 players land on an empty square => gear [0, 0], hearts [2, 2], takers [], share 0, hurt []
// going out: smallConfig(2, { hearts: 1 }); the weaker player in a clash has hearts 0, outRound equal to that round, isStanding false, and legalMoves [] afterwards
// an out player's later choice is ignored, whatever it is, and does not appear in any square
// crate: flatIsland({ 17: 1 }, [{ round: 1, cell: 17, gear: 3 }]); land on 16, move to 17 alone => +4 gear, prize 4
// untouched crate stays: same island, nobody on 17 in round 1 => state.ground[17] is 4
// the crate is not on the ground before its round: after landing only, state.ground[17] is 1
// last round: choosing anything but the last square throws IllegalMoveError
// rejects: a move 2 squares away; a move outside the zone; null for a standing player; choices.length !== config.players; any call when state.round is 5
// a rejected call changes nothing: JSON.stringify(state) is the same before and after the throw
// purity: JSON.stringify(state) is unchanged by a successful resolveRound
// storage round-trip: resolveRound(JSON.parse(JSON.stringify(state)), choices) equals resolveRound(state, choices)
// a full five-round match ends with state.round 5
```

- [ ] **Step 2: Run them and confirm they fail**

Run: `npm test -- resolve`
Expected: FAIL, `resolveRound` is not exported.

- [ ] **Step 3: Implement `resolveRound` and `IllegalMoveError`**

Validate every choice before changing anything. Add this round's crates to a copy of the ground. Group standing players by chosen square. Settle each square using the gear players held before the round: alone takes the prize; a single strongest player takes the prize and everyone else there loses a heart; players tied for strongest each gain `Math.ceil(prize / tied)` and the square is emptied, and everyone below them loses a heart. A player at 0 hearts gets `outRound` set to this round. Return a new state with `round + 1`.

- [ ] **Step 4: Run the tests**

Run: `npm test && npm run typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/shared/engine/match.ts src/shared/engine/resolve.test.ts
git commit -m "feat: resolve a round of a match"
```

---

### Task 6: Standings

**Files:**
- Create: `src/shared/engine/standings.ts`
- Test: `src/shared/engine/standings.test.ts`

**Interfaces:**
- Consumes: `MatchState` from Task 4.
- Produces:

```ts
export interface Placement { player: number; place: number; shared: boolean }
export function standings(state: MatchState): Placement[]; // best first; level players in ascending player order
```

- [ ] **Step 1: Write the failing test**

Build states by spreading a `newMatch` result and overriding `outRound`, `gear` and `hearts`.

```ts
// outRound [-1, -1, 3, 1], gear [5, 5, 9, 0], hearts [2, 2, 0, 0]
//   => [{ player: 0, place: 1, shared: true }, { player: 1, place: 1, shared: true }, { player: 2, place: 3, shared: false }, { player: 3, place: 4, shared: false }]
// standing beats more gear: outRound [-1, 4], gear [0, 9] => player 0 is 1st
// later out beats earlier out: outRound [2, 3], gear [9, 0] => player 1 is 1st
// hearts break a gear tie: outRound [-1, -1], gear [4, 4], hearts [1, 2] => player 1 is 1st, neither shared
// everyone level: 3 players, all standing, gear [0, 0, 0], hearts [2, 2, 2] => all place 1, all shared
// places skip after a tie: two at 1st means the next is 3rd
```

- [ ] **Step 2: Run it and confirm it fails**

Run: `npm test -- standings`
Expected: FAIL, `standings.ts` does not exist.

- [ ] **Step 3: Implement `standings`**

Order by standing first, then later `outRound`, then more gear, then more hearts. Players equal on all of these share a place.

- [ ] **Step 4: Run the tests**

Run: `npm test && npm run typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/shared/engine/standings.ts src/shared/engine/standings.test.ts
git commit -m "feat: rank players with shared places"
```

---

### Task 7: House players

**Files:**
- Create: `src/shared/engine/house.ts`
- Test: `src/shared/engine/house.test.ts`

**Interfaces:**
- Consumes: Tasks 1–5.
- Produces:

```ts
export type PersonaKind = 'bold' | 'careful' | 'steady' | 'loose';
export interface Persona { kind: PersonaKind; greed: number; caution: number; temperature: number }
export const PERSONAS: Record<PersonaKind, Persona>;
export function makePersona(rng: Rng): Persona;
export function houseChoice(state: MatchState, player: number, persona: Persona, rng: Rng): Cell;
```

- [ ] **Step 1: Write the failing test**

```ts
expect(PERSONAS).toEqual({
  bold: { kind: 'bold', greed: 1.6, caution: 0.5, temperature: 0.5 },
  careful: { kind: 'careful', greed: 0.8, caution: 2.2, temperature: 0.4 },
  steady: { kind: 'steady', greed: 1.1, caution: 1.2, temperature: 0.6 },
  loose: { kind: 'loose', greed: 0.6, caution: 0.6, temperature: 2.5 },
});
// over 2000 draws makePersona gives bold 15–25%, careful 20–30%, steady 35–45%, loose 10–20%
// legality: play 50 full matches of 24 house players (seeds 1..50); every choice is in legalMoves at the time, and every match reaches round 5
// determinism: the same state, persona and makeRng(9) give the same square twice
// last round: houseChoice returns the last square
// takes a free crate: round 1, a steady player alone with nobody within 2 squares, standing next to a +3 crate => chooses the crate square in at least 90 of 100 draws
// avoids a stronger player: round 2, a careful player with 0 gear and 1 heart; one reachable square holds 2 gear with a 5-gear opponent standing on it, another reachable square holds 1 gear with no opponent within reach => chooses the square with the opponent in at most 5 of 100 draws
```

- [ ] **Step 2: Run it and confirm it fails**

Run: `npm test -- house`
Expected: FAIL, `house.ts` does not exist.

- [ ] **Step 3: Implement `house.ts`**

`makePersona` draws once: below 0.2 bold, below 0.45 careful, below 0.85 steady, otherwise loose.

`houseChoice` scores every legal square and picks one by softmax with the persona's temperature (weight `exp((score - best) / temperature)`). With one legal square it returns it without drawing.

Landing score for a square, where `ground` is its gear and `first` is the first crate:

```
greed * ground
+ (0.8 if the square is exactly 1 from the first crate, else 0)
+ (-5 if the square is outside the Move 1 zone, else 0)
- 0.08 * distance to the last square
```

Move score, where `prize` is the gear on the square plus any crate landing on it this round, and `stronger` and `equal` count other standing players within 1 square of it whose gear is above, or equal to, this player's:

```
chance = stronger > 0 ? 0.12 / stronger : 1 / (1 + 0.7 * equal)
risk   = min(1, 0.4 * stronger) * (0.6 + 0.25 * prize) * (hearts === 1 ? 2.2 : 1)
score  = greed * prize * chance - caution * risk - 0.1 * distance to the last square
```

- [ ] **Step 4: Run the tests**

Run: `npm test && npm run typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/shared/engine/house.ts src/shared/engine/house.test.ts
git commit -m "feat: add house players"
```

---

### Task 8: Whole-match simulation, balance guard and public exports

**Files:**
- Create: `src/shared/engine/sim.ts`, `src/shared/engine/index.ts`
- Test: `src/shared/engine/sim.test.ts`

**Interfaces:**
- Consumes: everything above.
- Produces:

```ts
export function playHouseMatch(island: Island, config: GameConfig, rng: Rng): MatchState[]; // the state after each of the 5 rounds of a match of config.players house players; the last entry is the finished match
export interface SimReport {
  matches: number;
  standingPerRound: number[];       // mean players standing after each of the 5 rounds
  zeroGearShare: number;            // share of players finishing with 0 gear
  leaderAfterMove2Wins: number;     // share of matches where a 1st-place finisher held the most gear after Move 2
  meanWinnerGear: number;
}
export function simulate(seeds: readonly number[], matchesPerSeed: number, config: GameConfig): SimReport;
```

`index.ts` re-exports every public name from `grid`, `rng`, `config`, `island`, `match`, `standings`, `house` and `sim`. It does not export `testing`.

- [ ] **Step 1: Write the failing test**

```ts
const report = simulate([401, 402, 403, 404, 405, 406], 50, DEFAULT_CONFIG);
expect(report.matches).toBe(300);
expect(report.standingPerRound[0]).toBe(24);
expect(report.standingPerRound[4]).toBeGreaterThan(7); expect(report.standingPerRound[4]).toBeLessThan(17);
expect(report.zeroGearShare).toBeLessThan(0.1);
expect(report.leaderAfterMove2Wins).toBeGreaterThan(0.3); expect(report.leaderAfterMove2Wins).toBeLessThan(0.65);
expect(simulate([401], 20, DEFAULT_CONFIG)).toEqual(simulate([401], 20, DEFAULT_CONFIG));
// every twist: for each id in TWIST_IDS, simulate([501, 502], 10, configFor(id)) completes and reports matches 20
// three-hearts leaves more players standing at the end than the default over the same seeds
// index.ts: importing { makeIsland, newMatch, resolveRound, standings, houseChoice, configFor, simulate } from './index' gives functions
```

The balance bounds come from the bot runs recorded in the spec (12 standing, 3% with no gear, 45%). They are deliberately wide: the test is there to catch a rule being broken, not to pin the numbers.

- [ ] **Step 2: Run it and confirm it fails**

Run: `npm test -- sim`
Expected: FAIL, `sim.ts` does not exist.

- [ ] **Step 3: Implement `sim.ts` and `index.ts`**

`playHouseMatch` draws one persona per player, in player order, before the first round; in each round it draws the choices in player order, skipping players who are out.

`simulate` builds one island per seed with `makeIsland(seed, config)` and one `makeRng(seed * 31 + 7)` per seed, shared by that seed's matches.

- [ ] **Step 4: Run the whole suite**

Run: `npm test && npm run typecheck`
Expected: every test in all eight files passes, no type errors.

If a balance bound fails while every rule test passes, do not loosen the bound: report the measured numbers, because it means the engine plays differently from the tested prototype.

- [ ] **Step 5: Commit**

```bash
git add src/shared/engine/sim.ts src/shared/engine/index.ts src/shared/engine/sim.test.ts
git commit -m "feat: add match simulation and balance guard"
```

---

## Changes after the final review (2026-11-28)

The plan above is as written. Two things changed when the finished branch was reviewed:

- `makeIsland(seed: number, crateSeed: number, config: GameConfig): Island`, and `Island` gained `crateSeed`. Crates are drawn from `crateSeed` alone, because anyone who can see the ground can search for `seed`.
- `resolveRound` rejects a choice list with a hole in it, as well as `null`.

Carried into the server plan:

- Daily seeds come from a keyed hash (HMAC) of the date, never from `seedFromText`.
- `MatchState` and `RoundResult` must never be sent to a client. The first server task is a tested `viewFor(state, player)`.
- An `Rng` cannot be stored. Rebuild it each round from a stored, keyed lobby seed and the round number.
- The double-drop twist is not tuned and should not ship as it is.
