import type { Cell } from '../../shared/engine/grid';
import type { PersonaKind } from '../../shared/engine/house';

/** One place in a run's lobby. Seat 0 is always the player. */
export type Seat =
  | { kind: 'you' }
  | { kind: 'route'; username: string; route: Cell[] }
  | { kind: 'house'; name: string; persona: PersonaKind };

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
  /** The last day (as an island id) on which the player finished an official run. */
  lastIslandId: string | null;
  runs: number;
  wins: number;
}

/** Everything the game keeps. Each method maps onto Redis strings, hashes and sorted sets. */
export interface GameStore {
  getRun(islandId: string, userId: string, practice: boolean): Promise<RunRecord | null>;
  saveRun(run: RunRecord): Promise<void>;
  /** Returns false, changing nothing, if this user already has a route on this island. */
  addRoute(islandId: string, route: RouteRecord): Promise<boolean>;
  /** Newest first. */
  recentRoutes(islandId: string, limit: number): Promise<RouteRecord[]>;
  routeCount(islandId: string): Promise<number>;
  /** Best first: place, then gear, then hearts, then earlier finish. */
  leaderboard(islandId: string, limit: number): Promise<RouteRecord[]>;
  getRoute(islandId: string, userId: string): Promise<RouteRecord | null>;
  addLanding(islandId: string, cell: Cell): Promise<void>;
  /** 49 counts, one per square. */
  landings(islandId: string): Promise<number[]>;
  getStats(userId: string): Promise<PlayerStats>;
  saveStats(userId: string, stats: PlayerStats): Promise<void>;
  getWinner(islandId: string): Promise<RouteRecord | null>;
  /** Returns false, changing nothing, if a winner is already recorded. */
  setWinner(islandId: string, winner: RouteRecord): Promise<boolean>;
  getPostIsland(postId: string): Promise<string | null>;
  setPostIsland(postId: string, islandId: string): Promise<void>;
}

/** Lower is better. Gear and hearts stay far below 1000, places below 100. */
export function boardScore(route: RouteRecord): number {
  return route.place * 1e6 - route.gear * 1e3 - route.hearts;
}
