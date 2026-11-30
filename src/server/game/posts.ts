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
  /** Sets a user's flair in the subreddit. */
  setFlair(username: string, text: string): Promise<void>;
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
  // Older islands link to this post. If recording it fails, `islandForPost` records it when the post is opened.
  await deps.store.setIslandPost(islandId, postId).catch((error: unknown) => console.error('The island\'s post could not be recorded:', error));
  // Results are replies to one stickied comment. Without it they go on the post itself, so a failure here costs nothing else.
  try {
    await deps.store.setPostThread(postId, await deps.startThread(postId, THREAD_TEXT));
  } catch (error) {
    console.error('The results thread could not be started:', error);
  }
  return { postId, islandId, created: true };
}

/** The island a post shows. A post nobody recorded an island for is given today's, for good. An island with no recorded post takes this one. */
export async function islandForPost(store: GameStore, postId: string, now: number): Promise<string> {
  let islandId = await store.getPostIsland(postId);
  if (!islandId) {
    islandId = islandIdAt(now);
    await store.setPostIsland(postId, islandId);
  }
  // A post made before islands recorded their post, or whose record failed, is recorded when it is opened.
  if (!(await store.getIslandPost(islandId)) && !(await store.isPostRemoved(postId))) await store.setIslandPost(islandId, postId);
  return islandId;
}

export function flairText(daily: { number: number }): string {
  return `Island ${daily.number} winner`;
}

/**
 * Records an island's winner and gives them their flair, once. A flair that cannot be set is logged
 * and tried again on the next run; it never fails the job.
 */
async function closeAndAward(deps: PostDeps & { service: GameService }, islandId: string, now: number): Promise<void> {
  const winner = await deps.service.closeIsland(islandId, now);
  if (!winner || !(await deps.store.claimFlair(islandId))) return;
  try {
    const rules = await deps.store.pinIslandRules(islandId, dailyRules(islandId));
    const first = await deps.store.pinFirstIsland(islandId);
    await deps.setFlair(winner.username, flairText(dailyIsland(deps.keyed, islandId, rules, first)));
  } catch (error) {
    console.error('The winner\'s flair could not be set:', error);
    await deps.store.releaseFlair(islandId).catch((failure: unknown) => console.error('The flair claim could not be released:', failure));
  }
}

/**
 * The daily job: record yesterday's winner, give them their flair, and create today's post. The post
 * is attempted even if the close fails, and the job is safe to run again, so it is scheduled hourly
 * and a failure is retried.
 */
export async function runDailyJob(deps: PostDeps & { service: GameService }, now: number): Promise<void> {
  const attempts = await Promise.allSettled([closeAndAward(deps, previousIslandId(islandIdAt(now)), now), createDailyPost(deps, now)]);
  const failed = attempts.find((attempt): attempt is PromiseRejectedResult => attempt.status === 'rejected');
  if (failed) throw failed.reason;
}
