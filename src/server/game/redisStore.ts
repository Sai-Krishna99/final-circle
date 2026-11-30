import { CELL_COUNT } from '../../shared/engine/grid';
import { boardScore, type GameStore, type IslandRules, type PlayerStats, type RouteRecord, type RunRecord } from './store';

/** The transaction half of the Redis client the store needs. `exec` throws if a watched key changed. */
export interface RedisTx {
  multi(): Promise<void>;
  exec(): Promise<unknown[]>;
  unwatch(): Promise<unknown>;
  set(key: string, value: string, options?: { expiration?: Date }): Promise<unknown>;
  expire(key: string, seconds: number): Promise<unknown>;
  hSet(key: string, fieldValues: Record<string, string>): Promise<unknown>;
  hIncrBy(key: string, field: string, value: number): Promise<unknown>;
  zAdd(key: string, ...members: { member: string; score: number }[]): Promise<unknown>;
}

/** The part of Reddit's Redis client the store needs. Devvit's `redis` satisfies it as it is. */
export interface RedisLike {
  get(key: string): Promise<string | undefined>;
  /** With `nx`, returns "OK" if it wrote and "" if the key already existed. */
  set(key: string, value: string, options?: { nx?: boolean; expiration?: Date }): Promise<string>;
  expire(key: string, seconds: number): Promise<unknown>;
  del(...keys: string[]): Promise<void>;
  hGet(key: string, field: string): Promise<string | undefined>;
  hMGet(key: string, fields: string[]): Promise<(string | null)[]>;
  hGetAll(key: string): Promise<Record<string, string>>;
  hLen(key: string): Promise<number>;
  zRange(key: string, start: number, stop: number, options: { by: 'rank'; reverse?: boolean }): Promise<{ member: string; score: number }[]>;
  watch(...keys: string[]): Promise<RedisTx>;
}

/**
 * How long anything about a player is kept. Reddit asks apps not to hold user data longer, and expiry
 * is also how a deleted account's id leaves the store, since apps are not told about deletions.
 *
 * Everything stored about one island (runs, routes, leaderboard, winner, comment records) is forgotten
 * at the same moment: the end of the 30-day period, counted from the island's opening, in which it was
 * written. Expiring it together is what stops one player's later run from keeping another's data
 * alive, and what stops a player's run expiring while their leaderboard row stays.
 */
export const RETENTION_SECONDS = 30 * 24 * 60 * 60;
const RETENTION_MS = RETENTION_SECONDS * 1000;

const EMPTY_STATS: PlayerStats = { streak: 0, lastPlayedOn: null, runs: 0, wins: 0 };

const keys = {
  run: (islandId: string, userId: string, practice: boolean) => `fc:run:${islandId}:${userId}:${practice ? 'practice' : 'official'}`,
  routes: (islandId: string) => `fc:routes:${islandId}`,
  /** One per player per island: the gate that makes recording a route happen once. */
  gate: (islandId: string, userId: string) => `fc:gate:${islandId}:${userId}`,
  recent: (islandId: string) => `fc:recent:${islandId}`,
  board: (islandId: string) => `fc:board:${islandId}`,
  landings: (islandId: string) => `fc:landings:${islandId}`,
  stats: (userId: string) => `fc:stats:${userId}`,
  winner: (islandId: string) => `fc:winner:${islandId}`,
  rules: (islandId: string) => `fc:rules:${islandId}`,
  post: (postId: string) => `fc:post:${postId}`,
  /** Marks a post Reddit says was deleted, so it is never linked to again. */
  removed: (postId: string) => `fc:post-removed:${postId}`,
  islandPost: (islandId: string) => `fc:island-post:${islandId}`,
  commented: (islandId: string, userId: string) => `fc:commented:${islandId}:${userId}`,
  commentUrl: (islandId: string, userId: string) => `fc:comment-url:${islandId}:${userId}`,
  /** From a comment's id back to the island and player it belongs to, so a deleted comment can be forgotten. */
  commentOwner: (commentId: string) => `fc:comment:${commentId}`,
  thread: (postId: string) => `fc:thread:${postId}`,
  flair: (islandId: string) => `fc:flair:${islandId}`,
  daily: (islandId: string) => `fc:daily:${islandId}`,
  first: 'fc:first-island',
};

function parse<T>(text: string | null | undefined): T | null {
  return text ? (JSON.parse(text) as T) : null;
}

/** Equal scores are ordered by member, so the member starts with the finish time. */
function boardMember(route: RouteRecord): string {
  return `${String(route.finishedAt).padStart(15, '0')}:${route.userId}`;
}

/** Runs the queued transaction. False means a watched key changed and nothing was written. */
async function commit(tx: RedisTx): Promise<boolean> {
  try {
    await tx.exec();
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('transaction failed')) return false;
    throw error;
  }
}

/** The game's storage on Reddit's Redis. */
export class RedisStore implements GameStore {
  constructor(
    private readonly redis: RedisLike,
    private readonly now: () => number = Date.now,
  ) {}

  /**
   * When everything about an island written now must be gone: the end of the island's current 30-day
   * period. An id that is not a date gets 30 days from now.
   */
  private islandEnd(islandId: string): number {
    const now = this.now();
    const opened = Date.parse(`${islandId}T00:00:00Z`);
    if (Number.isNaN(opened)) return now + RETENTION_MS;
    const period = Math.max(0, Math.floor((now - opened) / RETENTION_MS));
    return opened + (period + 1) * RETENTION_MS;
  }

  /** Options for a `set` of island data. A plain `set` would clear a key's expiry, so every write passes these. */
  private island(islandId: string): { expiration: Date } {
    return { expiration: new Date(this.islandEnd(islandId)) };
  }

  /** Seconds until the island's data must be gone, for keys that are not written with `set`. */
  private islandSeconds(islandId: string): number {
    return Math.max(1, Math.ceil((this.islandEnd(islandId) - this.now()) / 1000));
  }

  /** A player's own counts live 30 days past the last time they were saved. */
  private player(): { expiration: Date } {
    return { expiration: new Date(this.now() + RETENTION_MS) };
  }

  async getRun(islandId: string, userId: string, practice: boolean): Promise<RunRecord | null> {
    return parse<RunRecord>(await this.redis.get(keys.run(islandId, userId, practice)));
  }

  async createRun(run: RunRecord): Promise<boolean> {
    const key = keys.run(run.islandId, run.userId, run.practice);
    if ((await this.redis.set(key, JSON.stringify(run), { nx: true, ...this.island(run.islandId) })) === 'OK') return true;
    const tx = await this.redis.watch(key);
    const stored = parse<RunRecord>(await this.redis.get(key));
    if (!stored || !(stored.practice && stored.finished)) {
      await tx.unwatch();
      return false;
    }
    await tx.multi();
    await tx.set(key, JSON.stringify(run), this.island(run.islandId));
    return commit(tx);
  }

  async saveRun(run: RunRecord, expectedChoices: number): Promise<boolean> {
    const key = keys.run(run.islandId, run.userId, run.practice);
    const tx = await this.redis.watch(key);
    const stored = parse<RunRecord>(await this.redis.get(key));
    if (!stored || stored.startedAt !== run.startedAt || stored.choices.length !== expectedChoices) {
      await tx.unwatch();
      return false;
    }
    await tx.multi();
    await tx.set(key, JSON.stringify(run), this.island(run.islandId));
    return commit(tx);
  }

  async addRoute(islandId: string, route: RouteRecord): Promise<boolean> {
    const gate = keys.gate(islandId, route.userId);
    const tx = await this.redis.watch(gate);
    if (await this.redis.get(gate)) {
      await tx.unwatch();
      return false;
    }
    await tx.multi();
    await tx.set(gate, '1', this.island(islandId));
    await tx.hSet(keys.routes(islandId), { [route.userId]: JSON.stringify(route) });
    await tx.zAdd(keys.recent(islandId), { member: route.userId, score: route.finishedAt });
    await tx.zAdd(keys.board(islandId), { member: boardMember(route), score: boardScore(route) });
    const landing = route.route[0];
    if (landing !== undefined) await tx.hIncrBy(keys.landings(islandId), String(landing), 1);
    // The island's shared records go when the runs and gates written in the same period go.
    const seconds = this.islandSeconds(islandId);
    for (const key of [keys.routes(islandId), keys.recent(islandId), keys.board(islandId), keys.landings(islandId)]) await tx.expire(key, seconds);
    return commit(tx);
  }

  private async routesFor(islandId: string, userIds: string[]): Promise<RouteRecord[]> {
    if (userIds.length === 0) return [];
    const stored = await this.redis.hMGet(keys.routes(islandId), userIds);
    return stored.map(text => parse<RouteRecord>(text)).filter((route): route is RouteRecord => route !== null);
  }

  async recentRoutes(islandId: string, limit: number): Promise<RouteRecord[]> {
    const newest = await this.redis.zRange(keys.recent(islandId), 0, limit - 1, { by: 'rank', reverse: true });
    return this.routesFor(islandId, newest.map(entry => entry.member));
  }

  async routeCount(islandId: string): Promise<number> {
    return this.redis.hLen(keys.routes(islandId));
  }

  async leaderboard(islandId: string, limit: number): Promise<RouteRecord[]> {
    const best = await this.redis.zRange(keys.board(islandId), 0, limit - 1, { by: 'rank' });
    return this.routesFor(islandId, best.map(entry => entry.member.slice(entry.member.indexOf(':') + 1)));
  }

  async getRoute(islandId: string, userId: string): Promise<RouteRecord | null> {
    return parse<RouteRecord>(await this.redis.hGet(keys.routes(islandId), userId));
  }

  async landings(islandId: string): Promise<number[]> {
    const counts = await this.redis.hGetAll(keys.landings(islandId));
    return Array.from({ length: CELL_COUNT }, (_, cell) => Number(counts[String(cell)] ?? 0));
  }

  async getStats(userId: string): Promise<PlayerStats> {
    return parse<PlayerStats>(await this.redis.get(keys.stats(userId))) ?? { ...EMPTY_STATS };
  }

  async saveStats(userId: string, stats: PlayerStats): Promise<void> {
    await this.redis.set(keys.stats(userId), JSON.stringify(stats), this.player());
  }

  async getWinner(islandId: string): Promise<RouteRecord | null> {
    return parse<RouteRecord>(await this.redis.get(keys.winner(islandId)));
  }

  async setWinner(islandId: string, winner: RouteRecord): Promise<boolean> {
    return (await this.redis.set(keys.winner(islandId), JSON.stringify(winner), { nx: true, ...this.island(islandId) })) === 'OK';
  }

  async pinIslandRules(islandId: string, rules: IslandRules): Promise<IslandRules> {
    await this.redis.set(keys.rules(islandId), JSON.stringify(rules), { nx: true });
    return parse<IslandRules>(await this.redis.get(keys.rules(islandId))) ?? rules;
  }

  async pinFirstIsland(islandId: string): Promise<string> {
    await this.redis.set(keys.first, islandId, { nx: true });
    return (await this.redis.get(keys.first)) ?? islandId;
  }

  async getPostIsland(postId: string): Promise<string | null> {
    return (await this.redis.get(keys.post(postId))) ?? null;
  }

  async setPostIsland(postId: string, islandId: string): Promise<void> {
    await this.redis.set(keys.post(postId), islandId);
  }

  async setIslandPost(islandId: string, postId: string): Promise<void> {
    await this.redis.set(keys.islandPost(islandId), postId);
  }

  async getIslandPost(islandId: string): Promise<string | null> {
    return (await this.redis.get(keys.islandPost(islandId))) ?? null;
  }

  async claimComment(islandId: string, userId: string): Promise<boolean> {
    return (await this.redis.set(keys.commented(islandId, userId), 'claimed', { nx: true, ...this.island(islandId) })) === 'OK';
  }

  async releaseComment(islandId: string, userId: string): Promise<void> {
    await this.redis.del(keys.commented(islandId, userId));
  }

  async hasCommented(islandId: string, userId: string): Promise<boolean> {
    return Boolean(await this.redis.get(keys.commented(islandId, userId)));
  }

  async setComment(islandId: string, userId: string, comment: { id: string; url: string }): Promise<void> {
    await this.redis.set(keys.commentUrl(islandId, userId), comment.url, this.island(islandId));
    await this.redis.set(keys.commentOwner(comment.id), JSON.stringify({ islandId, userId }), this.island(islandId));
  }

  async removePost(postId: string): Promise<void> {
    const islandId = await this.redis.get(keys.post(postId));
    if (islandId && (await this.redis.get(keys.islandPost(islandId))) === postId) await this.redis.del(keys.islandPost(islandId));
    await this.redis.del(keys.thread(postId));
    await this.redis.set(keys.removed(postId), '1');
  }

  async isPostRemoved(postId: string): Promise<boolean> {
    return Boolean(await this.redis.get(keys.removed(postId)));
  }

  async removeComment(commentId: string, postId: string): Promise<void> {
    if ((await this.redis.get(keys.thread(postId))) === commentId) await this.redis.del(keys.thread(postId));
    const owner = parse<{ islandId: string; userId: string }>(await this.redis.get(keys.commentOwner(commentId)));
    if (!owner) return;
    await this.redis.del(keys.commentOwner(commentId), keys.commentUrl(owner.islandId, owner.userId), keys.commented(owner.islandId, owner.userId));
  }

  async getCommentUrl(islandId: string, userId: string): Promise<string | null> {
    return (await this.redis.get(keys.commentUrl(islandId, userId))) ?? null;
  }

  async setPostThread(postId: string, commentId: string): Promise<void> {
    await this.redis.set(keys.thread(postId), commentId);
  }

  async getPostThread(postId: string): Promise<string | null> {
    return (await this.redis.get(keys.thread(postId))) ?? null;
  }

  async claimFlair(islandId: string): Promise<boolean> {
    return (await this.redis.set(keys.flair(islandId), 'claimed', { nx: true })) === 'OK';
  }

  async releaseFlair(islandId: string): Promise<void> {
    await this.redis.del(keys.flair(islandId));
  }

  async claimDailyPost(islandId: string): Promise<boolean> {
    return (await this.redis.set(keys.daily(islandId), 'claimed', { nx: true })) === 'OK';
  }

  async releaseDailyPost(islandId: string): Promise<void> {
    await this.redis.del(keys.daily(islandId));
  }
}
