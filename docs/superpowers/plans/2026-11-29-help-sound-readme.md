# Help, Sound and Listing Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Finish what the submission still lacks: a "How it works" sheet, optional sound, a README that describes the real game, and an icon for the app listing.

**Architecture:** As in plans 4 and 5, everything that decides what is shown or played is a pure, tested function in `src/client` (`howItWorks`, `cueFor`, the sound preference). The two parts that cannot be tested here, the Web Audio synth and the icon drawing script, are small and kept apart. No server change, no game rule change.

**Tech Stack:** React 19, plain CSS, Web Audio (oscillators only, no audio files), Vitest. The icon is drawn once by a Python script run with `uv run --with pillow`; Pillow is not a project dependency.

**Spec:** `docs/superpowers/specs/2026-11-28-final-circle-design.md` (sections 2, 8, 10, 12). This is plan 6. It builds on plans 1 to 5, including their "Changes after the final review" sections. The owner waived separate plan reviews on 2026-11-28.

## Global Constraints

- Sound is off until the player turns it on. The choice is remembered on the device. Nothing plays before a tap.
- No audio files and no request to an outside host: every sound is synthesised.
- The help sheet is available at any time and never required. It states the rules as the engine applies them: gear is compared before anyone picks up; the most gear on a square takes everything there; players level on the most gear split it; anyone with less loses a heart; a player with no hearts is out; places go by how far a player got, then gear, then hearts.
- Numbers in the help sheet come from the island's own rules (`island.hearts`, the twist), never from defaults.
- No scrolling at phone size (390 wide, 640 to 844 tall; 360 wide at 640), with the help sheet open or closed. Measured in the preview.
- Works in light and dark. Text contrast 4.5:1. Every new control has a visible keyboard focus and is at least 44px in each direction.
- The README describes only what exists. No screenshots that are not real, no claims about players or numbers that were not measured.
- No emojis in code, commits or the README.
- Never run `devvit publish`.
- Test-first for everything except `src/client/audio.ts` (heard, not asserted) and `tools/icon.py`.
- Conventional commits with no author or co-author lines.

## Review Focus

- Storage that throws or is missing (private mode, a webview that blocks it): sound stays off, the toggle still works for the session, nothing crashes.
- A browser with no Web Audio: turning sound on does nothing and shows no error.
- A run reloaded mid-way, or one that jumps from a move straight to the result because the player went out: exactly one cue, and none on a plain reload.
- The help sheet opened on the last round (no square to select) and while a request is in flight: it opens, closes, and the move is not sent twice.
- A long island name or twist at 360 wide with the two new buttons beside the main button: nothing clipped.

---

### Task 1: The "How it works" sheet

**Files:** Modify `src/client/copy.ts`, `src/client/components/GameScreen.tsx`, `src/client/components/icons.tsx`, `src/client/index.css`. Create `src/client/components/HelpSheet.tsx`. Tests: `src/client/copy.test.ts`, `src/client/screens.test.tsx`.

**Interfaces:**

```ts
// copy.ts
export function howItWorks(island: IslandSummary): { title: string; text: string }[];
// HelpSheet.tsx
export const HelpSheet: (props: { island: IslandSummary; onClose: () => void }) => JSX.Element;
// GameScreen gains
help: boolean; onHelp: (open: boolean) => void;
```

Exact text for a standard island with two hearts (six entries, in this order):

1. "The goal" / "Be on the last square after five rounds, holding more gear than anyone else there."
2. "A round" / "Everyone picks a square at the same moment: a landing, three moves of one square, then the last square."
3. "Sharing a square" / "Gear is compared before anyone picks up. The most gear takes everything on the square. Players level on the most split it."
4. "Hearts" / "Anyone on the square with less gear loses a heart. You start with 2. Lose them all and you are out."
5. "Crates and the storm" / "A crate lands on Moves 1, 2 and 3; the map shows this move's and the next. The storm closes in each round, and squares it covers are lost."
6. "One run a day" / "Your first run on an island is official and goes on the leaderboard. After it you can play again for practice."

On an island with a twist, a seventh entry: "This island" / the twist's label and blurb, for example "Fog bank. You can see how many players are on a square, not their gear." Entry 4 uses the island's own number of hearts.

- [ ] Copy tests with the sentences above, for a standard island, a three-heart island (entry 4 reads "You start with 3.") and a fog island (seven entries).
- [ ] Screen tests: `HelpSheet` renders every title and text, has `role="dialog"`, `aria-modal="true"`, a labelled heading and a "Close" button; `GameScreen` shows a "How it works" button (`aria-label`, `aria-expanded`), renders the sheet only when `help` is true, and still renders the board under it.
- [ ] Implement. The bottom row becomes `[help] [main button] [sound]`: two 44px square buttons either side of the main button, so no height is spent. The sheet covers the game column (`position: absolute; inset: 0`), focuses its close button, and closes on Escape. `game.tsx` holds `help`.
- [ ] `npm test && npm run typecheck && npm run lint`, commit `feat: add a how-it-works sheet`.

### Task 2: Optional sound

**Files:** Create `src/client/cues.ts`, `src/client/soundPref.ts`, `src/client/audio.ts` and tests for the first two. Modify `src/client/game.tsx`, `src/client/components/GameScreen.tsx`, `src/client/components/icons.tsx`, `src/client/screens.test.tsx`.

**Interfaces:**

```ts
// cues.ts
export type Cue = 'tap' | 'move' | 'gain' | 'hurt' | 'out' | 'finish' | 'win';
/** The sound for a run that has just changed. Null when no new round was played. */
export function cueFor(previous: RunSnapshot | null, next: RunSnapshot): Cue | null;
// soundPref.ts (key "fc:sound")
export function readSound(storage: Pick<Storage, 'getItem'> | null): boolean;
export function writeSound(storage: Pick<Storage, 'setItem'> | null, on: boolean): void;
// audio.ts
export function play(cue: Cue): void;   // does nothing without Web Audio
export function unlock(): void;         // creates and resumes the audio context; call from a tap
// GameScreen gains
sound: boolean; onSound: (on: boolean) => void;
```

`cueFor`: null when `previous` is null, when it is a different run (`practice` differs or the island differs), or when `next.rounds.length <= previous.rounds.length`. Otherwise: with an outcome, `win` for place 1, `out` if the player is not standing, else `finish`; without one, from the player's entry in the newest round: `hurt` if hurt, `gain` if they gained, else `move`.

- [ ] `cueFor` tests for each branch above, using `runAfter` from the fixtures, including a jump of several rounds to a finished run (one cue) and a reload (`previous` null: no cue).
- [ ] `soundPref` tests: off by default; on after writing `true`; off again after `false`; a null storage and a storage whose methods throw both read as off and write without throwing.
- [ ] Implement `cues.ts`, `soundPref.ts`, then `audio.ts`: one shared `AudioContext`, each cue two or three short sine or triangle notes with a fast gain envelope, peak gain 0.12.
- [ ] Screen tests: the sound button reads "Turn sound on" with `aria-pressed="false"` when off and "Turn sound off" with `aria-pressed="true"` when on.
- [ ] Wire `game.tsx`: `sound` state starts from `readSound`; the toggle calls `unlock()`, writes the choice and plays `tap` when turning on; selecting a square plays `tap`; each new snapshot plays `cueFor(previous, next)`. All behind `sound`.
- [ ] Checks, commit `feat: add optional sound`.

### Task 3: README and listing icon

**Files:** Rewrite `README.md`. Create `tools/icon.py`, `assets/icon.png`. Modify `devvit.json`, `src/server/config.test.ts`.

- [ ] Config test first: `marketingAssets.icon` names a file that exists, is a PNG of 1024 by 1024 (read from its header) and is at most 500 KB.
- [ ] `tools/icon.py`: the trig-point mark over contour rings on the dark ground, in the game's own colours, drawn at twice the size and scaled down. Run with `uv run --with pillow python tools/icon.py`. Add `"marketingAssets": { "icon": "assets/icon.png" }` to `devvit.json`.
- [ ] README, for a judge and for a player, in this order: what it is in three sentences; how a run goes; the rule for a shared square; twists (the five, from `TWIST_INFO`); what other redditors add (recorded routes as opponents, leaderboard, result comments, winner flair, landing map); what changes daily and what happens to old posts; fairness (the server decides every outcome, seeds are keyed, no future move reaches the browser); how it is built; how to run the tests, the local preview and a playtest; repository layout; licence. The `spike/` prototypes get one line under layout.
- [ ] Checks, commit `docs: describe the game in the README and add the listing icon`.

### Task 4: Fit and the check on Reddit

- [ ] In the preview at the six sizes: the game screen with the two new buttons, the help sheet open (standard and twist island), light and dark. No page scroll, nothing clipped, focus visible on both buttons and the close button. Fix what does not fit.
- [ ] Upload with `npm run dev`. The owner checks on r/final_circle_dev: the help sheet opens and closes; sound is off, turns on, and each cue is audible and not annoying on a phone and on desktop; the upload accepted the icon.
- [ ] Commit any fit fixes as `fix: …`.

## Not in this plan

The Devpost text and video, the public demo subreddit, making the repo public, and the items deferred by plans 4 and 5.

---

## Changes after the final review

The whole-branch review (2026-11-29) found no Critical and four Important items, plus wording corrections.

**Different from the plan as written**

- The help text changed to match the engine. Entry 1 is "Outlast the others and reach the last square with the most gear. Places go by how far you got, then gear, then hearts." Entry 2 says "three moves of up to one square". Entry 3 ends "split it, rounding up." Entry 5 ends "squares it covers can no longer be entered." Entry 6 is titled "One official run".
- "How it works" is on the result screen as well as the game screen (`ResultScreen` takes `help` and `onHelp`).
- The sound button is always named "Sound"; `aria-pressed` says whether it is on.
- `game.tsx` does not store whether the sheet is open. It stores which run snapshot it was opened on, so any new round or run closes it.
- While the sheet is open, everything under it is `inert` (a `fc-under` wrapper that adds no box).
- `audio.ts`: a sound that cannot start within 300 ms is dropped; confirming a move unlocks audio when sound is on.

**Still open**

- The owner's checks: listen to the sounds on a phone and on desktop; the icon on the app page; light mode by eye.
- The README has no demo link or screenshot yet, because neither exists.
- No DOM test environment, so Escape, focus and the container's wiring are checked by hand only.
