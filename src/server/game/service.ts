import { ROUNDS, type TwistId } from '../../shared/engine/config';
import type { Cell } from '../../shared/engine/grid';
import type { MatchState } from '../../shared/engine/match';
import { standings } from '../../shared/engine/standings';
import { boardView, roundView, type BoardView, type RoundView } from '../../shared/view';
import { closesAt, dailyIsland, islandIdAt, keyedWith, opensAt, previousIslandId, type DailyIsland, type Keyed } from './daily';
import { buildSeats } from './lobby';
import { replay, runKey, type Replay } from './replay';
import type { GameStore, PlayerStats, RouteRecord, RunRecord, Seat } from './store';

/** Who is asking, and when. The service never reads the clock itself. */
export interface Session {
  userId: string;
  username: string;
  now: number;
}

export interface SeatName {
  name: string;
  house: boolean;
}

export interface RunOutcome {
  place: number;
  shared: boolean;
  players: number;
  gear: number;
  hearts: number;
  /** Seats that finished first. */
  winners: number[];
}

export interface IslandSummary {
  id: string;
  number: number;
  name: string;
  twist: TwistId;
}

/** Everything a player may see of their run. Safe to send to that player. */
export interface RunSnapshot {
  island: IslandSummary;
  practice: boolean;
  /** Seat 0 is the player, under their own username. */
  seats: SeatName[];
  board: BoardView;
  /** One per resolved round, oldest first. */
  rounds: RoundView[];
  /** Null until the match is finished. */
  outcome: RunOutcome | null;
}

/** The request does not fit the run: not opened, finished, wrong round, or practice not allowed yet. */
export class RunStateError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RunStateError';
  }
}

/** What a player may see of an island after, or instead of, playing it. */
export interface IslandResults {
  island: IslandSummary;
  /** Official runs finished on this island. */
  played: number;
  /** The top entries, best first, with every route's squares removed. */
  leaderboard: RouteRecord[];
  /** The player's own entry, with their route. */
  yours: RouteRecord | null;
  /** Landings per square. Null until the player has finished their official run. */
  landings: number[] | null;
  /** The recorded winner, once the day is closed. */
  winner: { username: string; gear: number } | null;
  stats: PlayerStats;
}

/** How many recent routes a new lobby is drawn from. */
const ROUTE_POOL = 60;
const LEADERBOARD_SIZE = 20;
/** How far down the leaderboard to look for an on-time winner. */
const WINNER_SEARCH = 100;

function summaryOf(daily: DailyIsland): IslandSummary {
  return { id: daily.id, number: daily.number, name: daily.name, twist: daily.twist };
}

function seatName(seat: Seat, run: RunRecord): SeatName {
  if (seat.kind === 'you') return { name: run.username, house: false };
  return seat.kind === 'route' ? { name: seat.username, house: false } : { name: seat.name, house: true };
}

function outcomeOf(final: MatchState): RunOutcome {
  const placements = standings(final);
  const mine = placements.find(placement => placement.player === 0)!;
  return {
    place: mine.place,
    shared: mine.shared,
    players: final.config.players,
    gear: final.gear[0] as number,
    hearts: final.hearts[0] as number,
    winners: placements.filter(placement => placement.place === 1).map(placement => placement.player),
  };
}

function snapshotOf(run: RunRecord, daily: DailyIsland, played: Replay): RunSnapshot {
  const final = played.states.at(-1) as MatchState;
  return {
    island: summaryOf(daily),
    practice: run.practice,
    seats: run.seats.map(seat => seatName(seat, run)),
    board: boardView(final, 0),
    rounds: played.results.map(result => roundView(result, 0)),
    outcome: final.round >= ROUNDS ? outcomeOf(final) : null,
  };
}

/** A streak counts consecutive days on which the player finished an official run, whichever island it was. */
function statsAfter(stats: PlayerStats, playedOn: string, won: boolean): PlayerStats {
  let streak = 1;
  if (stats.lastIslandId === playedOn) streak = stats.streak;
  else if (stats.lastIslandId === previousIslandId(playedOn)) streak = stats.streak + 1;
  return { streak, lastIslandId: playedOn, runs: stats.runs + 1, wins: stats.wins + (won ? 1 : 0) };
}

export class GameService {
  private readonly keyed: Keyed;

  constructor(
    private readonly store: GameStore,
    secret: string,
  ) {
    this.keyed = keyedWith(secret);
  }

  /** Returns the player's run on an island, creating it (and fixing its lobby) the first time. */
  async open(session: Session, islandId: string, practice = false): Promise<RunSnapshot> {
    const daily = this.islandFor(session, islandId);
    if (practice) {
      const official = await this.store.getRun(islandId, session.userId, false);
      if (!official?.finished) throw new RunStateError('Finish your official run before practising.');
    }
    let run = await this.store.getRun(islandId, session.userId, practice);
    if (!run || (practice && run.finished)) {
      run = await this.createRun(session, daily, practice);
    }
    return snapshotOf(run, daily, replay(run, daily, this.keyed));
  }

  /** Plays the player's next round. `round` must be the round the run is waiting on. */
  async move(session: Session, islandId: string, round: number, cell: Cell, practice = false): Promise<RunSnapshot> {
    const daily = this.islandFor(session, islandId);
    const run = await this.store.getRun(islandId, session.userId, practice);
    if (!run) throw new RunStateError('Open the run before moving.');
    if (run.finished) throw new RunStateError('This run is finished.');
    if (round !== run.choices.length) throw new RunStateError(`This run is waiting on round ${run.choices.length}, not ${round}.`);

    const next: RunRecord = { ...run, choices: [...run.choices, cell] };
    const played = replay(next, daily, this.keyed);
    const final = played.states.at(-1) as MatchState;
    if (final.round >= ROUNDS) {
      next.finished = true;
      next.finishedAt = session.now;
    }
    await this.store.saveRun(next);
    if (next.finished && !practice) await this.record(session, next, final);
    return snapshotOf(next, daily, played);
  }

  /** The leaderboard and the player's own standing on an island. */
  async results(session: Session, islandId: string): Promise<IslandResults> {
    const daily = this.islandFor(session, islandId);
    const yours = await this.store.getRoute(islandId, session.userId);
    const winner = await this.store.getWinner(islandId);
    return {
      island: summaryOf(daily),
      played: await this.store.routeCount(islandId),
      leaderboard: (await this.store.leaderboard(islandId, LEADERBOARD_SIZE)).map(entry => ({ ...entry, route: [] })),
      yours,
      landings: yours ? await this.store.landings(islandId) : null,
      winner: winner ? { username: winner.username, gear: winner.gear } : null,
      stats: await this.store.getStats(session.userId),
    };
  }

  /**
   * Records the day's winner: the best route finished before the day ended. Safe to call again; the
   * first recorded winner stands. Returns null, recording nothing, if nobody finished in time.
   */
  async closeIsland(islandId: string, now: number): Promise<RouteRecord | null> {
    if (now < closesAt(islandId)) throw new RunStateError('This island\'s day has not ended.');
    const recorded = await this.store.getWinner(islandId);
    if (recorded) return recorded;
    const winner = (await this.store.leaderboard(islandId, WINNER_SEARCH)).find(entry => !entry.late);
    if (!winner) return null;
    await this.store.setWinner(islandId, winner);
    return winner;
  }

  /** The island for an id. Throws if the id is not a date or the island's day has not started. */
  private islandFor(session: Session, islandId: string): DailyIsland {
    if (session.now < opensAt(islandId)) throw new RunStateError('This island has not opened yet.');
    return dailyIsland(this.keyed, islandId);
  }

  private async createRun(session: Session, daily: DailyIsland, practice: boolean): Promise<RunRecord> {
    const run: RunRecord = {
      islandId: daily.id,
      userId: session.userId,
      username: session.username,
      practice,
      seats: [],
      choices: [],
      finished: false,
      startedAt: session.now,
      finishedAt: null,
    };
    const key = runKey(run);
    const routes = await this.store.recentRoutes(daily.id, ROUTE_POOL);
    run.seats = buildSeats(routes, daily.config.players, session.userId, label => this.keyed(`lobby:${key}:${label}`));
    await this.store.saveRun(run);
    return run;
  }

  /** Stores a finished official run as a route, a landing and a stats update. */
  private async record(session: Session, run: RunRecord, final: MatchState): Promise<void> {
    const outcome = outcomeOf(final);
    const route: RouteRecord = {
      userId: run.userId,
      username: run.username,
      route: [...run.choices],
      place: outcome.place,
      shared: outcome.shared,
      gear: outcome.gear,
      hearts: outcome.hearts,
      finishedAt: session.now,
      late: session.now >= closesAt(run.islandId),
    };
    if (!(await this.store.addRoute(run.islandId, route))) return;
    await this.store.addLanding(run.islandId, run.choices[0] as Cell);
    const stats = await this.store.getStats(run.userId);
    await this.store.saveStats(run.userId, statsAfter(stats, islandIdAt(session.now), outcome.place === 1));
  }
}
