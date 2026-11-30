import type { GameConfig, TwistId } from '../../shared/engine/config';
import type { Cell } from '../../shared/engine/grid';
import type { PersonaKind } from '../../shared/engine/house';
import type { RunOutcome } from '../../shared/protocol';

export type { RunOutcome } from '../../shared/protocol';

/** One place in a run's lobby. Seat 0 is always the player. */
export type Seat =
  | { kind: 'you' }
  | { kind: 'route'; username: string; route: Cell[] }
  | { kind: 'house'; name: string; persona: PersonaKind };

/** The rules an island is played by, fixed the first time anyone opens it. */
export interface IslandRules {
  twist: TwistId;
  config: GameConfig;
}

/** A run as stored: its fixed lobby and the player's choices so far. The match is rebuilt from these. */
export interface RunRecord {
  islandId: string;
  userId: string;
  username: string;
  practice: boolean;
  seats: Seat[];
  /** The player's squares so far, one per round they played. */
  choices: Cell[];
  finished: boolean;
  startedAt: number;
  finishedAt: number | null;
  /** Set when the run finishes, so the result shown never changes afterwards. */
  outcome: RunOutcome | null;
}

/** A finished official run: an opponent for later players and a leaderboard entry. */
export interface RouteRecord {
  userId: string;
  username: string;
  route: Cell[];
  place: number;
  shared: boolean;
  gear: number;
  hearts: number;
  finishedAt: number;
  /** Finished after the island's day had closed. */
  late: boolean;
}

export interface PlayerStats {
  streak: number;
  /** The last UTC day (YYYY-MM-DD) on which the player finished an official run. */
  lastPlayedOn: string | null;
  runs: number;
  wins: number;
}

/** Everything the game keeps. Each method maps onto Redis strings, hashes and sorted sets. */
export interface GameStore {
  getRun(islandId: string, userId: string, practice: boolean): Promise<RunRecord | null>;
  /**
   * Stores a new run. Returns false, changing nothing, if one is already stored for this island,
   * user and kind, unless the stored one is a finished practice run, which is replaced.
   */
  createRun(run: RunRecord): Promise<boolean>;
  /**
   * Stores a run's next state. Returns false, changing nothing, unless the stored run has the same
   * `startedAt` and exactly `expectedChoices` choices. This is what stops a repeated request.
   */
  saveRun(run: RunRecord, expectedChoices: number): Promise<boolean>;
  /**
   * Records a finished official run and counts its landing square, as one step. Returns false,
   * changing nothing, if this user already has a route on this island.
   */
  addRoute(islandId: string, route: RouteRecord): Promise<boolean>;
  /** Newest first. */
  recentRoutes(islandId: string, limit: number): Promise<RouteRecord[]>;
  routeCount(islandId: string): Promise<number>;
  /** Best first: place, then gear, then hearts, then earlier finish. */
  leaderboard(islandId: string, limit: number): Promise<RouteRecord[]>;
  getRoute(islandId: string, userId: string): Promise<RouteRecord | null>;
  /** 49 counts, one per square. */
  landings(islandId: string): Promise<number[]>;
  getStats(userId: string): Promise<PlayerStats>;
  saveStats(userId: string, stats: PlayerStats): Promise<void>;
  getWinner(islandId: string): Promise<RouteRecord | null>;
  /** Returns false, changing nothing, if a winner is already recorded. */
  setWinner(islandId: string, winner: RouteRecord): Promise<boolean>;
  /** Stores the rules if the island has none yet, and returns the rules the island is pinned to. */
  pinIslandRules(islandId: string, rules: IslandRules): Promise<IslandRules>;
  /** Stores the island as this installation's first if it has none yet, and returns the first. Islands are numbered from it. */
  pinFirstIsland(islandId: string): Promise<string>;
  getPostIsland(postId: string): Promise<string | null>;
  setPostIsland(postId: string, islandId: string): Promise<void>;
  /** Records the newest post made for an island, replacing any earlier one. */
  setIslandPost(islandId: string, postId: string): Promise<void>;
  getIslandPost(islandId: string): Promise<string | null>;
  /** Claims the one result comment a player may post on an island. True the first time only. */
  claimComment(islandId: string, userId: string): Promise<boolean>;
  /** Gives up a claim whose comment could not be posted, so it can be tried again. */
  releaseComment(islandId: string, userId: string): Promise<void>;
  hasCommented(islandId: string, userId: string): Promise<boolean>;
  /** Records a player's result comment: its address, and an index from the comment back to the player. */
  setComment(islandId: string, userId: string, comment: { id: string; url: string }): Promise<void>;
  /**
   * Forgets a deleted post's results thread and the island's link to it, and remembers that the post
   * was deleted. Which island it showed is kept, so the post is never given a different one.
   */
  removePost(postId: string): Promise<void>;
  isPostRemoved(postId: string): Promise<boolean>;
  /**
   * Forgets a comment Reddit says was deleted. For a result comment that is its address, its index
   * and the claim, so the player may post again. For a post's results thread it is the thread record.
   * Does nothing for a comment the game does not know.
   */
  removeComment(commentId: string, postId: string): Promise<void>;
  getCommentUrl(islandId: string, userId: string): Promise<string | null>;
  /** Records the stickied results comment of a post. */
  setPostThread(postId: string, commentId: string): Promise<void>;
  getPostThread(postId: string): Promise<string | null>;
  /** Claims the flair for an island's winner. True the first time only, so it is given once. */
  claimFlair(islandId: string): Promise<boolean>;
  /** Gives up a claim whose flair could not be set, so it can be tried again. */
  releaseFlair(islandId: string): Promise<void>;
  /** Claims the scheduled post for an island. True the first time only, so the daily job posts once. */
  claimDailyPost(islandId: string): Promise<boolean>;
  /** Gives up a claim whose post could not be created, so it can be tried again. */
  releaseDailyPost(islandId: string): Promise<void>;
}

/** Lower is better. Gear and hearts stay far below 1000, places below 100. */
export function boardScore(route: RouteRecord): number {
  return route.place * 1e6 - route.gear * 1e3 - route.hearts;
}
