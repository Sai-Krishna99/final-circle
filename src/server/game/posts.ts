import type { TwistId } from '../../shared/engine/config';
import { TWIST_INFO } from '../../shared/twists';
import { THREAD_TEXT } from './comment';
import { dailyIsland, dailyRules, islandIdAt, previousIslandId, type Keyed } from './daily';
import type { GameService } from './service';
import type { GameStore } from './store';

export function postTitle(daily: { number: number; name: string; twist: TwistId }): string {
  const twist = daily.twist === 'none' ? '' : ` (${TWIST_INFO[daily.twist].label})`;
  return `Final Circle #${daily.number}: ${daily.name}${twist}`;
}

/** The address of a post. Accepts the id with or without its `t3_` prefix. */
export function postUrl(subredditName: string, postId: string): string {
  return `https://www.reddit.com/r/${subredditName}/comments/${postId.replace(/^t3_/, '')}/`;
}

/** Everything the game asks of Reddit. Implemented in `platform.ts`, faked in tests. */
export interface RedditCalls {
  /** Creates the post on Reddit and returns its id. */
  submit(title: string): Promise<string>;
  /** Posts the stickied results comment on a post and returns the comment's id. */
  startThread(postId: string, text: string): Promise<string>;
}

export interface PostDeps extends RedditCalls {
  store: GameStore;
  keyed: Keyed;
}

export interface DailyPostResult {
  /** Null when no post was created. */
  postId: string | null;
  islandId: string;
  created: boolean;
}

/**
 * Creates the post for the island of `now`. Without `force` it creates at most one post per island,
 * however often it is called. With `force` (a moderator asking) it always creates one.
 */
export async function createDailyPost(deps: PostDeps, now: number, force = false): Promise<DailyPostResult> {
  const islandId = islandIdAt(now);
  const claimed = await deps.store.claimDailyPost(islandId);
  if (!claimed && !force) return { postId: null, islandId, created: false };
  let postId: string;
  try {
    const rules = await deps.store.pinIslandRules(islandId, dailyRules(islandId));
    const first = await deps.store.pinFirstIsland(islandId);
    postId = await deps.submit(postTitle(dailyIsland(deps.keyed, islandId, rules, first)));
  } catch (error) {
    // No post was made, so let the next run try again.
    if (claimed) await deps.store.releaseDailyPost(islandId);
    throw error;
  }
  // The post exists from here on. If this fails the claim is kept, so it is never posted twice;
  // `islandForPost` gives the post its island the first time it is opened.
  await deps.store.setPostIsland(postId, islandId);
  await deps.store.setIslandPost(islandId, postId);
  // Results are replies to one stickied comment. Without it they go on the post itself, so a failure here costs nothing else.
  try {
    await deps.store.setPostThread(postId, await deps.startThread(postId, THREAD_TEXT));
  } catch (error) {
    console.error('The results thread could not be started:', error);
  }
  return { postId, islandId, created: true };
}

/** The island a post shows. A post nobody recorded an island for is given today's, for good. */
export async function islandForPost(store: GameStore, postId: string, now: number): Promise<string> {
  const recorded = await store.getPostIsland(postId);
  if (recorded) return recorded;
  const today = islandIdAt(now);
  await store.setPostIsland(postId, today);
  return today;
}

/**
 * The daily job: record yesterday's winner and create today's post. Each is attempted even if the
 * other fails, and the job is safe to run again, so it is scheduled hourly and a failure is retried.
 */
export async function runDailyJob(deps: PostDeps & { service: GameService }, now: number): Promise<void> {
  const attempts = await Promise.allSettled([deps.service.closeIsland(previousIslandId(islandIdAt(now)), now), createDailyPost(deps, now)]);
  const failed = attempts.find((attempt): attempt is PromiseRejectedResult => attempt.status === 'rejected');
  if (failed) throw failed.reason;
}
