import { CELL_COUNT } from '../../shared/engine/grid';
import { boardScore, type GameStore, type IslandRules, type PlayerStats, type RouteRecord, type RunRecord } from './store';

const EMPTY_STATS: PlayerStats = { streak: 0, lastPlayedOn: null, runs: 0, wins: 0 };

function runId(run: Pick<RunRecord, 'islandId' | 'userId' | 'practice'>): string {
  return `${run.islandId}|${run.userId}|${run.practice}`;
}

/** A GameStore held in memory, for tests. */
export class MemoryStore implements GameStore {
  private readonly runs = new Map<string, RunRecord>();
  private readonly routes = new Map<string, Map<string, RouteRecord>>();
  private readonly landingCounts = new Map<string, number[]>();
  private readonly stats = new Map<string, PlayerStats>();
  private readonly winners = new Map<string, RouteRecord>();
  private readonly postIslands = new Map<string, string>();
  private readonly islandPosts = new Map<string, string>();
  private readonly removedPosts = new Set<string>();
  private readonly comments = new Set<string>();
  private readonly threads = new Map<string, string>();
  private readonly commentUrls = new Map<string, string>();
  /** Comment id to the `island:user` it belongs to. */
  private readonly commentOwners = new Map<string, string>();
  private readonly flairClaims = new Set<string>();
  private readonly rules = new Map<string, IslandRules>();
  private readonly dailyClaims = new Set<string>();
  private firstIsland: string | null = null;

  private routesOn(islandId: string): RouteRecord[] {
    return [...(this.routes.get(islandId)?.values() ?? [])].map(route => structuredClone(route));
  }

  async getRun(islandId: string, userId: string, practice: boolean): Promise<RunRecord | null> {
    const run = this.runs.get(runId({ islandId, userId, practice }));
    return run ? structuredClone(run) : null;
  }

  async createRun(run: RunRecord): Promise<boolean> {
    const stored = this.runs.get(runId(run));
    if (stored && !(stored.practice && stored.finished)) return false;
    this.runs.set(runId(run), structuredClone(run));
    return true;
  }

  async saveRun(run: RunRecord, expectedChoices: number): Promise<boolean> {
    const stored = this.runs.get(runId(run));
    if (!stored || stored.startedAt !== run.startedAt || stored.choices.length !== expectedChoices) return false;
    this.runs.set(runId(run), structuredClone(run));
    return true;
  }

  async addRoute(islandId: string, route: RouteRecord): Promise<boolean> {
    const onIsland = this.routes.get(islandId) ?? new Map<string, RouteRecord>();
    if (onIsland.has(route.userId)) return false;
    onIsland.set(route.userId, structuredClone(route));
    this.routes.set(islandId, onIsland);
    const landing = route.route[0];
    if (landing !== undefined) {
      const counts = this.landingCounts.get(islandId) ?? new Array<number>(CELL_COUNT).fill(0);
      counts[landing] = (counts[landing] ?? 0) + 1;
      this.landingCounts.set(islandId, counts);
    }
    return true;
  }

  async recentRoutes(islandId: string, limit: number): Promise<RouteRecord[]> {
    return this.routesOn(islandId)
      .sort((a, b) => b.finishedAt - a.finishedAt)
      .slice(0, limit);
  }

  async routeCount(islandId: string): Promise<number> {
    return this.routes.get(islandId)?.size ?? 0;
  }

  async leaderboard(islandId: string, limit: number): Promise<RouteRecord[]> {
    return this.routesOn(islandId)
      .sort((a, b) => boardScore(a) - boardScore(b) || a.finishedAt - b.finishedAt || a.userId.localeCompare(b.userId))
      .slice(0, limit);
  }

  async getRoute(islandId: string, userId: string): Promise<RouteRecord | null> {
    const route = this.routes.get(islandId)?.get(userId);
    return route ? structuredClone(route) : null;
  }

  async landings(islandId: string): Promise<number[]> {
    return [...(this.landingCounts.get(islandId) ?? new Array<number>(CELL_COUNT).fill(0))];
  }

  async getStats(userId: string): Promise<PlayerStats> {
    return { ...(this.stats.get(userId) ?? EMPTY_STATS) };
  }

  async saveStats(userId: string, stats: PlayerStats): Promise<void> {
    this.stats.set(userId, { ...stats });
  }

  async getWinner(islandId: string): Promise<RouteRecord | null> {
    const winner = this.winners.get(islandId);
    return winner ? structuredClone(winner) : null;
  }

  async setWinner(islandId: string, winner: RouteRecord): Promise<boolean> {
    if (this.winners.has(islandId)) return false;
    this.winners.set(islandId, structuredClone(winner));
    return true;
  }

  async pinIslandRules(islandId: string, rules: IslandRules): Promise<IslandRules> {
    if (!this.rules.has(islandId)) this.rules.set(islandId, structuredClone(rules));
    return structuredClone(this.rules.get(islandId) as IslandRules);
  }

  async pinFirstIsland(islandId: string): Promise<string> {
    this.firstIsland ??= islandId;
    return this.firstIsland;
  }

  async getPostIsland(postId: string): Promise<string | null> {
    return this.postIslands.get(postId) ?? null;
  }

  async setPostIsland(postId: string, islandId: string): Promise<void> {
    this.postIslands.set(postId, islandId);
  }

  async setIslandPost(islandId: string, postId: string): Promise<void> {
    this.islandPosts.set(islandId, postId);
  }

  async getIslandPost(islandId: string): Promise<string | null> {
    return this.islandPosts.get(islandId) ?? null;
  }

  async claimComment(islandId: string, userId: string): Promise<boolean> {
    const key = `${islandId}:${userId}`;
    if (this.comments.has(key)) return false;
    this.comments.add(key);
    return true;
  }

  async releaseComment(islandId: string, userId: string): Promise<void> {
    this.comments.delete(`${islandId}:${userId}`);
  }

  async hasCommented(islandId: string, userId: string): Promise<boolean> {
    return this.comments.has(`${islandId}:${userId}`);
  }

  async setComment(islandId: string, userId: string, comment: { id: string; url: string }): Promise<void> {
    this.commentUrls.set(`${islandId}:${userId}`, comment.url);
    this.commentOwners.set(comment.id, `${islandId}:${userId}`);
  }

  async removePost(postId: string): Promise<void> {
    const islandId = this.postIslands.get(postId);
    if (islandId !== undefined && this.islandPosts.get(islandId) === postId) this.islandPosts.delete(islandId);
    this.threads.delete(postId);
    this.removedPosts.add(postId);
  }

  async isPostRemoved(postId: string): Promise<boolean> {
    return this.removedPosts.has(postId);
  }

  async removeComment(commentId: string, postId: string): Promise<void> {
    if (this.threads.get(postId) === commentId) this.threads.delete(postId);
    const owner = this.commentOwners.get(commentId);
    if (owner === undefined) return;
    this.commentOwners.delete(commentId);
    this.commentUrls.delete(owner);
    this.comments.delete(owner);
  }

  async getCommentUrl(islandId: string, userId: string): Promise<string | null> {
    return this.commentUrls.get(`${islandId}:${userId}`) ?? null;
  }

  async setPostThread(postId: string, commentId: string): Promise<void> {
    this.threads.set(postId, commentId);
  }

  async getPostThread(postId: string): Promise<string | null> {
    return this.threads.get(postId) ?? null;
  }

  async claimFlair(islandId: string): Promise<boolean> {
    if (this.flairClaims.has(islandId)) return false;
    this.flairClaims.add(islandId);
    return true;
  }

  async releaseFlair(islandId: string): Promise<void> {
    this.flairClaims.delete(islandId);
  }

  async claimDailyPost(islandId: string): Promise<boolean> {
    if (this.dailyClaims.has(islandId)) return false;
    this.dailyClaims.add(islandId);
    return true;
  }

  async releaseDailyPost(islandId: string): Promise<void> {
    this.dailyClaims.delete(islandId);
  }
}
