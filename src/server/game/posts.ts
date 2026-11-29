import type { TwistId } from '../../shared/engine/config';
import { TWIST_INFO } from '../../shared/twists';
import { dailyIsland, dailyRules, islandIdAt, previousIslandId, type Keyed } from './daily';
import type { GameService } from './service';
import type { GameStore } from './store';

export function postTitle(daily: { number: number; name: string; twist: TwistId }): string {
  const twist = daily.twist === 'none' ? '' : ` (${TWIST_INFO[daily.twist].label})`;
  return `Final Circle #${daily.number}: ${daily.name}${twist}`;
}

export interface PostDeps {
  store: GameStore;
  keyed: Keyed;
  /** Creates the post on Reddit and returns its id. */
  submit(title: string): Promise<string>;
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
  try {
    const rules = await deps.store.pinIslandRules(islandId, dailyRules(islandId));
    const first = await deps.store.pinFirstIsland(islandId);
    const postId = await deps.submit(postTitle(dailyIsland(deps.keyed, islandId, rules, first)));
    await deps.store.setPostIsland(postId, islandId);
    return { postId, islandId, created: true };
  } catch (error) {
    if (claimed) await deps.store.releaseDailyPost(islandId);
    throw error;
  }
}

/** The island a post shows. A post nobody recorded an island for is given today's, for good. */
export async function islandForPost(store: GameStore, postId: string, now: number): Promise<string> {
  const recorded = await store.getPostIsland(postId);
  if (recorded) return recorded;
  const today = islandIdAt(now);
  await store.setPostIsland(postId, today);
  return today;
}

/** The daily job: record yesterday's winner, then create today's post. Safe to run more than once. */
export async function runDailyJob(deps: PostDeps & { service: GameService }, now: number): Promise<void> {
  await deps.service.closeIsland(previousIslandId(islandIdAt(now)), now);
  await createDailyPost(deps, now);
}
