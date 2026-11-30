# Devvit Rules Compliance Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Bring the app in line with the parts of Reddit's Devvit Rules it does not yet meet: stored player data is deleted, deleted posts and comments are forgotten, and the app carries its own privacy policy, terms and a way to report a problem.

**Architecture:** Retention is a property of the Redis store: every key that holds player data is written with a 30-day expiry, so nothing has to remember to clean up. Deletions arrive as Devvit triggers on `/internal` routes and call two new store methods. The privacy policy and terms are data in `src/client/legal.ts`, shown inside the help sheet and mirrored in `PRIVACY.md` and `TERMS.md`, with a test that keeps the two in step.

**Tech Stack:** As before. Devvit Redis `set(..., { expiration })` and `expire(key, seconds)`; triggers `onPostDelete` and `onCommentDelete`.

**Spec:** `docs/superpowers/specs/2026-11-28-final-circle-design.md`, and Reddit's Devvit Rules (`docs/devvit_rules.md` in reddit/devvit-docs, read 2026-11-29). This is plan 7. It builds on plans 1 to 6, including their "Changes after the final review" sections. The owner waived separate plan reviews on 2026-11-28 and chose the 30-day retention on 2026-11-29.

## Global Constraints

- Rules being met, in Reddit's words where short: a deleted account's "user ID (t2_*) must be completely removed" from Redis; on post and comment delete the app "must delete all content related to the post and/or comment"; Reddit recommends "deleting any stored user data within 30 days"; an app that collects personal information needs its own terms of service and privacy policy with "a link to both in your app"; apps must "provide app users with a way to report issues with the app".
- `devvit.json` has no account-delete trigger, so expiry is the mechanism for deleted accounts. The privacy policy says so plainly.
- Player data and its expiry: a key holding a user id, a username, a route or a result expires 30 days after it was last written. That is: runs, the route gate, the routes hash, the recent and leaderboard sets, the landing counts, the winner record, player stats, the comment claim, the comment address and the comment index.
- Not player data, kept: the secret, the first island, island rules, post-to-island and island-to-post records, results thread ids, the daily-post and flair claims.
- This changes one promise of the spec: an island stays playable for good, but its runs, leaderboard and winner are forgotten 30 days after its last run. Nothing else about play changes.
- The privacy policy and terms state only what the code does. No promise of a manual process that does not exist.
- Server platform facts not yet run on Reddit: `set` with `expiration`, `expire`, and the two delete triggers. They are checked on the dev subreddit.
- No scrolling at phone size on the game and result screens. The legal pages may scroll inside the help sheet.
- The README overview is 1000 words or fewer.
- Never run `devvit publish`. Test-first except `src/server/index.ts`, `src/server/platform.ts` and `devvit.json`. Conventional commits, no author lines.

## Review Focus

- A key written inside a transaction, and one written with `nx`: both carry the expiry, and a second `nx` write that loses does not shorten or remove it.
- A player who plays an island again after its data expired: a fresh official run starts and nothing throws.
- A delete event for a post or comment the game knows nothing about: nothing is removed and the trigger answers success.
- A result comment deleted on Reddit: its address and index are forgotten and the player may post again; the result itself stays.
- The results thread comment deleted by a moderator: later results go on the post itself.

---

### Task 1: Thirty-day expiry on player data

**Files:** Modify `src/server/game/redisStore.ts`, `src/server/game/fakeRedis.ts`. Tests: `src/server/game/redisStore.test.ts`.

**Interfaces:**

```ts
// redisStore.ts
export const RETENTION_SECONDS = 30 * 24 * 60 * 60;
// RedisLike.set options gain `expiration?: Date`; RedisLike and RedisTx gain
expire(key: string, seconds: number): Promise<unknown>;
// RedisTx.set gains the options argument
export class RedisStore { constructor(redis: RedisLike, now?: () => number) }
// fakeRedis.ts
export class FakeRedis { constructor(now?: () => number) }  // a key past its expiry reads as missing
```

- [ ] Tests with a clock that the test moves: a run, a route with its leaderboard row and landing, the winner, stats, a comment claim and a comment address are all readable 29 days after the last write and gone after 31; the rules, the post's island, the island's post, the thread and the first island are still there after 31 days; a claim that loses (`nx`) keeps the original expiry; after expiry a new run can be created and a new route recorded.
- [ ] Implement `expiration` and `expire` in `FakeRedis`, then the expiries in `RedisStore`.
- [ ] `npm test`, commit `feat: delete stored player data after 30 days`.

### Task 2: Forget deleted posts and comments

**Files:** Modify `devvit.json`, `src/server/game/store.ts`, `memoryStore.ts`, `redisStore.ts`, `storeContract.ts`, `service.ts`, `src/server/routes/game.ts`, `src/server/routes/internal.ts`, `src/server/index.ts`, `src/server/platform.ts`, `tools/preview.ts`. Tests beside each tested file, and `src/server/config.test.ts`.

**Interfaces:**

```ts
// store.ts: setCommentUrl is replaced by
/** Records a player's result comment: its address, and an index from the comment back to the player. */
setComment(islandId: string, userId: string, comment: { id: string; url: string }): Promise<void>;
/** Forgets everything stored about a post: its island, its results thread, and the island's link to it. */
removePost(postId: string): Promise<void>;
/** Forgets a comment: a result comment's address, index and claim, or a post's results thread. */
removeComment(commentId: string, postId: string): Promise<void>;
// service.ts: postResult's `post` and routes/game.ts GameApiDeps.postComment return { id: string; url: string }
// routes/internal.ts: InternalDeps gains
removePost(postId: string): Promise<void>;
removeComment(commentId: string, postId: string): Promise<void>;
// devvit.json triggers: onPostDelete -> /internal/triggers/on-post-delete, onCommentDelete -> /internal/triggers/on-comment-delete
```

- [ ] Store contract tests: after `removePost` the post has no island and no thread, and the island's post is cleared only if it was that post; `removeComment` on a result comment clears the address and lets the comment be claimed again, and leaves the route and stats alone; `removeComment` on a thread comment clears the thread; both do nothing for unknown ids.
- [ ] Service and route tests: `postResult` stores the id and address; the two trigger routes call the store with the ids from the event body, answer `{ status: 'success' }`, and answer success without calling anything when an id is missing.
- [ ] Implement; `platform.ts` returns `{ id, url }` from `submitUserComment`. The config test's "every trigger points at a route that exists" covers the two new entries.
- [ ] Checks, commit `feat: forget deleted posts and comments`.

### Task 3: Privacy, terms and reporting a problem, in the app

**Files:** Create `src/client/legal.ts`, `PRIVACY.md`, `TERMS.md`, `src/client/legal.test.ts`. Modify `src/client/components/HelpSheet.tsx`, `GameScreen.tsx`, `ResultScreen.tsx`, `src/client/game.tsx`, `src/client/index.css`, `src/client/screens.test.tsx`.

**Interfaces:**

```ts
// legal.ts
export const PRIVACY: { title: string; text: string }[];
export const TERMS: { title: string; text: string }[];
export function reportUrl(subredditName: string): string; // https://www.reddit.com/message/compose?to=/r/<name>
// HelpSheet gains
onReport: (() => void) | null;
```

- [ ] `legal.test.ts`: every `PRIVACY` text appears in `PRIVACY.md` and every `TERMS` text in `TERMS.md`; the privacy policy names what is stored (username, user ID, squares, result, streak), the 30 days, and that nothing leaves Reddit; `reportUrl('final_circle_dev')` is `https://www.reddit.com/message/compose?to=/r/final_circle_dev`.
- [ ] Screen tests: the help sheet has "Privacy" and "Terms" buttons; "Report a problem" appears only when `onReport` is given.
- [ ] Implement: the sheet keeps which page it shows (rules, privacy, terms) with a "Back to the rules" button on the other two; `game.tsx` builds `onReport` from the client context's subreddit name and `navigateTo`.
- [ ] Checks, commit `feat: add a privacy policy, terms and a way to report a problem`.

### Task 4: README within the limit, preview, fit

**Files:** Modify `README.md`, `src/server/config.test.ts`.

- [ ] Test: the README is 1000 words or fewer.
- [ ] Trim it (keep every section a player or judge needs; shorten "How it is built" and "Running it"), add a short "Your data" section linking `PRIVACY.md` and `TERMS.md`, and say that an island's history is kept for 30 days.
- [ ] Preview at the six sizes: the help sheet's three pages, game and result screens unchanged.
- [ ] Upload with `npm run dev`. On r/final_circle_dev: a run still loads and finishes (expiry writes accepted); delete a result comment on Reddit and see the button offer to post again.
- [ ] Commit `docs: trim the README and describe data retention`.

---

## Changes after the final review

The whole-branch review (2026-11-29) found one Critical and five Important items.

**Different from the plan as written**

- Retention is not "30 days after each key was last written". Everything stored about an island (runs, the route gate, routes, the recent and leaderboard sets, landing counts, the winner, comment claims, addresses and the comment index) expires together, at the end of the 30-day period, counted from the island's opening, in which it was written. `RedisStore` has `island(islandId)` and `islandSeconds(islandId)` for this. Only player stats keep a sliding 30 days from their last save. The plan's version let a later run by anyone keep an earlier player's id alive, and let a player's run expire while their leaderboard row stayed.
- `removePost` keeps which island the post showed and marks the post removed (`fc:post-removed:<id>`, `isPostRemoved`). `islandForPost` never links a removed post as an island's post.
- The privacy policy has a "Why" entry and states retention as "no later than 30 days after you play". `tools/legal.ts` writes `PRIVACY.md` and `TERMS.md` from `src/client/legal.ts`.
- The help sheet's heading takes focus when the page changes.
- The server does not log the commenter's name or the comment's address.

**Still open**

- On Reddit: whether the expiry writes are accepted and whether the delete triggers fire as expected. Watch the playtest log and play a run after the upload.
- Something written late in an island's 30-day period lives less than 30 days.
- Delete events are not told apart by who deleted; a removed thread is not re-created; a deleted daily post is not re-posted automatically.
- The privacy policy and terms have not been read by a lawyer.
