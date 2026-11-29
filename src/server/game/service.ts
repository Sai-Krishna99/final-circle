import { ROUNDS } from '../../shared/engine/config';
import type { Cell } from '../../shared/engine/grid';
import type { MatchState } from '../../shared/engine/match';
import { standings } from '../../shared/engine/standings';
import type { BoardRow, IslandSummary, ResultsView, RunOutcome, RunSnapshot, SeatName, StartCard, TodayLink, WinnerRoute } from '../../shared/protocol';
import { boardView, roundView } from '../../shared/view';
import { resultComment } from './comment';
import { closesAt, dailyIsland, dailyRules, islandIdAt, keyedWith, opensAt, previousIslandId, type DailyIsland, type Keyed } from './daily';
import { buildSeats } from './lobby';
import { replay, runKey, type Replay } from './replay';
import type { GameStore, PlayerStats, RouteRecord, RunRecord, Seat } from './store';

export type { IslandSummary, RunOutcome, RunSnapshot, SeatName } from '../../shared/protocol';

/** Who is asking, and when. The service never reads the clock itself. */
export interface Session {
  userId: string;
  username: string;
  now: number;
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
  /** The player has posted this result as a comment. */
  commented: boolean;
  /** Where that comment is. Null if it was not posted, or its address was not kept. */
  commentUrl: string | null;
}

/** How many recent routes a new lobby is drawn from. */
const ROUTE_POOL = 60;
const LEADERBOARD_SIZE = 20;
/** How far down the leaderboard to look for an on-time winner. */
const WINNER_SEARCH = 100;

function summaryOf(daily: DailyIsland): IslandSummary {
  return { id: daily.id, number: daily.number, name: daily.name, twist: daily.twist, lastSquare: daily.island.lastSquare, hearts: daily.config.hearts };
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

/** The path of the first other player who finished first. Null if the match is not over or the player won alone. */
function winnerOf(outcome: RunOutcome | null, played: Replay): WinnerRoute | null {
  const others = (outcome?.winners ?? []).filter(seat => seat !== 0);
  if (others.length === 0) return null;
  const seat = Math.min(...others);
  return { seat, stops: played.states.slice(1).map(state => ({ cell: state.position[seat] as Cell, gear: state.gear[seat] as number })) };
}

function snapshotOf(run: RunRecord, daily: DailyIsland, played: Replay, coach: boolean): RunSnapshot {
  const final = played.states.at(-1) as MatchState;
  const outcome = run.outcome ?? (final.round >= ROUNDS ? outcomeOf(final) : null);
  return {
    island: summaryOf(daily),
    practice: run.practice,
    coach,
    seats: run.seats.map(seat => seatName(seat, run)),
    board: boardView(final, 0),
    rounds: played.results.map(result => roundView(result, 0)),
    outcome,
    winner: winnerOf(outcome, played),
  };
}

function rowOf(route: RouteRecord): BoardRow {
  return { username: route.username, place: route.place, shared: route.shared, gear: route.gear, hearts: route.hearts, late: route.late };
}

/** A streak is only worth showing while it can still be continued: played today or yesterday. */
function liveStreak(stats: PlayerStats, now: number): number {
  const today = islandIdAt(now);
  return stats.lastPlayedOn === today || stats.lastPlayedOn === previousIslandId(today) ? stats.streak : 0;
}

/** A streak counts consecutive days on which the player finished an official run, whichever island it was. */
function statsAfter(stats: PlayerStats, playedOn: string, won: boolean): PlayerStats {
  let streak = 1;
  if (stats.lastPlayedOn === playedOn) streak = stats.streak;
  else if (stats.lastPlayedOn === previousIslandId(playedOn)) streak = stats.streak + 1;
  return { streak, lastPlayedOn: playedOn, runs: stats.runs + 1, wins: stats.wins + (won ? 1 : 0) };
}

/** Turns a post id into the address a browser can open. */
export type PostUrl = (postId: string) => string;

const anySubreddit: PostUrl = postId => `https://www.reddit.com/comments/${postId.replace(/^t3_/, '')}/`;

export class GameService {
  private readonly keyed: Keyed;

  constructor(
    private readonly store: GameStore,
    secret: string,
    private readonly postUrl: PostUrl = anySubreddit,
  ) {
    this.keyed = keyedWith(secret);
  }

  /** Returns the player's run on an island, creating it (and fixing its lobby) the first time. */
  async open(session: Session, islandId: string, practice = false): Promise<RunSnapshot> {
    const daily = await this.islandFor(session, islandId);
    if (practice) {
      const official = await this.store.getRun(islandId, session.userId, false);
      if (!official?.finished) throw new RunStateError('Finish your official run before practising.');
    }
    let run = await this.store.getRun(islandId, session.userId, practice);
    if (!run || (practice && run.finished)) {
      const built = await this.buildRun(session, daily, practice);
      // If another request created the run first, play that one: a run has exactly one lobby.
      run = (await this.store.createRun(built)) ? built : await this.store.getRun(islandId, session.userId, practice);
      if (!run) throw new RunStateError('The run could not be started. Try again.');
    }
    const played = replay(run, daily, this.keyed);
    // A finish that failed halfway leaves a finished run with no route. Put it right here.
    if (run.finished && !run.practice && !(await this.store.getRoute(islandId, session.userId))) {
      await this.record(run, played.states.at(-1) as MatchState);
    }
    return snapshotOf(run, daily, played, await this.coaching(session, practice));
  }

  /** Plays the player's next round. `round` must be the round the run is waiting on. */
  async move(session: Session, islandId: string, round: number, cell: Cell, practice = false): Promise<RunSnapshot> {
    const daily = await this.islandFor(session, islandId);
    const run = await this.store.getRun(islandId, session.userId, practice);
    if (!run) throw new RunStateError('Open the run before moving.');
    if (run.finished) throw new RunStateError('This run is finished.');
    if (round !== run.choices.length) throw new RunStateError(`This run is waiting on round ${run.choices.length}, not ${round}.`);

    const coach = await this.coaching(session, practice);
    const next: RunRecord = { ...run, choices: [...run.choices, cell] };
    const played = replay(next, daily, this.keyed);
    const final = played.states.at(-1) as MatchState;
    if (final.round >= ROUNDS) {
      next.finished = true;
      next.finishedAt = session.now;
      next.outcome = outcomeOf(final);
    }
    // Refused if another request already played this round.
    if (!(await this.store.saveRun(next, run.choices.length))) throw new RunStateError('This round has already been played.');
    if (next.finished && !practice) await this.record(next, final);
    return snapshotOf(next, daily, played, coach);
  }

  /** The leaderboard and the player's own standing on an island. */
  async results(session: Session, islandId: string): Promise<IslandResults> {
    const daily = await this.islandFor(session, islandId);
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
      commented: yours !== null && (await this.store.hasCommented(islandId, session.userId)),
      commentUrl: yours !== null ? await this.store.getCommentUrl(islandId, session.userId) : null,
    };
  }

  /**
   * Posts the player's finished official result through `post`, once, and returns the comment's
   * address. The text is built here from the stored result, so nothing the browser sends can end up
   * in a comment.
   */
  async postResult(session: Session, islandId: string, post: (text: string) => Promise<{ id: string; url: string }>): Promise<string> {
    const daily = await this.islandFor(session, islandId);
    const [route, run] = await Promise.all([this.store.getRoute(islandId, session.userId), this.store.getRun(islandId, session.userId, false)]);
    if (!route || !run?.outcome) throw new RunStateError('Finish your official run before posting your result.');
    if (!(await this.store.claimComment(islandId, session.userId))) throw new RunStateError('You have already posted this result.');
    let comment: { id: string; url: string };
    try {
      const stats = await this.store.getStats(session.userId);
      comment = await post(
        resultComment({
          username: route.username,
          island: summaryOf(daily),
          place: route.place,
          shared: route.shared,
          players: run.outcome.players,
          gear: route.gear,
          hearts: route.hearts,
          streak: liveStreak(stats, session.now),
        }),
      );
    } catch (error) {
      // Nothing was posted, so let the player try again. The reason it failed matters more than a failed release.
      await this.store.releaseComment(islandId, session.userId).catch((failure: unknown) => console.error('A comment claim could not be released:', failure));
      throw error;
    }
    // The comment exists from here on, whether or not its address can be kept.
    await this.store.setComment(islandId, session.userId, comment).catch((failure: unknown) => console.error('A comment\'s address could not be stored:', failure));
    return comment.url;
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

  /** What the post shows before the game is opened. Works for a logged-out visitor (`userId` null). */
  async card(islandId: string, now: number, userId: string | null): Promise<StartCard> {
    const daily = await this.island(islandId, now);
    const [played, winner, today] = await Promise.all([this.store.routeCount(islandId), this.store.getWinner(previousIslandId(islandId)), this.today(islandId, now)]);
    const card: StartCard = {
      island: summaryOf(daily),
      played,
      loggedIn: userId !== null,
      yours: null,
      inProgress: false,
      yesterday: winner ? { username: winner.username, gear: winner.gear } : null,
      streak: 0,
      today,
    };
    if (userId === null) return card;
    const [route, run, stats] = await Promise.all([
      this.store.getRoute(islandId, userId),
      this.store.getRun(islandId, userId, false),
      this.store.getStats(userId),
    ]);
    return { ...card, yours: route ? rowOf(route) : null, inProgress: run !== null && !run.finished, streak: liveStreak(stats, now) };
  }

  /** The leaderboard and the player's own standing, in the form sent to the browser. */
  async resultsView(session: Session, islandId: string): Promise<ResultsView> {
    const results = await this.results(session, islandId);
    const ranked = await this.store.leaderboard(islandId, WINNER_SEARCH);
    const position = ranked.findIndex(entry => entry.userId === session.userId);
    return {
      island: results.island,
      played: results.played,
      leaderboard: results.leaderboard.map(rowOf),
      yours: results.yours ? { ...rowOf(results.yours), route: results.yours.route, rank: position === -1 ? null : position + 1 } : null,
      landings: results.landings,
      winner: results.winner,
      commented: results.commented,
      commentUrl: results.commentUrl,
      stats: { streak: liveStreak(results.stats, session.now), runs: results.stats.runs, wins: results.stats.wins },
      today: await this.today(islandId, session.now),
    };
  }

  /** Today's island and its post, for a visitor on an older island. Null on today's own island and until today's post exists. */
  private async today(islandId: string, now: number): Promise<TodayLink | null> {
    const todayId = islandIdAt(now);
    if (todayId === islandId) return null;
    const postId = await this.store.getIslandPost(todayId);
    if (!postId) return null;
    const daily = await this.island(todayId, now);
    return { number: daily.number, name: daily.name, url: this.postUrl(postId) };
  }

  /** A player is coached until they have finished one official run. */
  private async coaching(session: Session, practice: boolean): Promise<boolean> {
    return !practice && (await this.store.getStats(session.userId)).runs === 0;
  }

  /** The island for an id, under the rules it was first opened with. Throws if the id is not a date or its day has not started. */
  private async island(islandId: string, now: number): Promise<DailyIsland> {
    if (now < opensAt(islandId)) throw new RunStateError('This island has not opened yet.');
    const rules = await this.store.pinIslandRules(islandId, dailyRules(islandId));
    const first = await this.store.pinFirstIsland(islandId);
    return dailyIsland(this.keyed, islandId, rules, first);
  }

  /** As `island`, for a player. Throws if the visitor is not logged in. */
  private async islandFor(session: Session, islandId: string): Promise<DailyIsland> {
    if (!session.userId) throw new RunStateError('Log in to play.');
    return this.island(islandId, session.now);
  }

  /** Builds a new run with its lobby chosen. Does not store it. */
  private async buildRun(session: Session, daily: DailyIsland, practice: boolean): Promise<RunRecord> {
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
      outcome: null,
    };
    const key = runKey(run);
    const routes = await this.store.recentRoutes(daily.id, ROUTE_POOL);
    run.seats = buildSeats(routes, daily.config.players, session.userId, label => this.keyed(`lobby:${key}:${label}`));
    return run;
  }

  /**
   * Stores a finished official run as a route (with its landing) and a stats update. Uses the run's
   * own finish time, so recording it late, after a failure, gives the same result.
   */
  private async record(run: RunRecord, final: MatchState): Promise<void> {
    const outcome = run.outcome ?? outcomeOf(final);
    const finishedAt = run.finishedAt as number;
    const route: RouteRecord = {
      userId: run.userId,
      username: run.username,
      route: [...run.choices],
      place: outcome.place,
      shared: outcome.shared,
      gear: outcome.gear,
      hearts: outcome.hearts,
      finishedAt,
      late: finishedAt >= closesAt(run.islandId),
    };
    if (!(await this.store.addRoute(run.islandId, route))) return;
    const stats = await this.store.getStats(run.userId);
    await this.store.saveStats(run.userId, statsAfter(stats, islandIdAt(finishedAt), outcome.place === 1));
  }
}
