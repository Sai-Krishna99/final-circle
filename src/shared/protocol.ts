import type { TwistId } from './engine/config';
import type { Cell } from './engine/grid';
import type { BoardView, RoundView } from './view';

/** Everything the browser and the server exchange. Types only: nothing here may hold a seed or a user id. */

export interface IslandSummary {
  id: string;
  number: number;
  name: string;
  twist: TwistId;
  /** Marked on the map from the start, so it is no secret. */
  lastSquare: Cell;
  /** Hearts every player starts with, under this island's own rules. */
  hearts: number;
}

export interface SeatName {
  name: string;
  /** House players are always labelled as such. */
  house: boolean;
}

/** How a finished run ended for the player. */
export interface RunOutcome {
  place: number;
  shared: boolean;
  players: number;
  gear: number;
  hearts: number;
  /** Seats that finished first. */
  winners: number[];
}

/** The path of the player who won the match, shown once the run is over. */
export interface WinnerRoute {
  /** Index into `seats`. Never 0. */
  seat: number;
  /** One per round, oldest first: the square stood on and the gear held after that round. */
  stops: { cell: Cell; gear: number }[];
}

/** Everything a player may see of their run. */
export interface RunSnapshot {
  island: IslandSummary;
  practice: boolean;
  /** The player has never finished an official run, so the screen explains itself. */
  coach: boolean;
  /** Seat 0 is the player, under their own username. */
  seats: SeatName[];
  board: BoardView;
  /** One per resolved round, oldest first. */
  rounds: RoundView[];
  /** Null until the match is finished. */
  outcome: RunOutcome | null;
  /** Another player who finished first. Null until the match is finished, and when the player won alone. */
  winner: WinnerRoute | null;
}

/** One line of a leaderboard. */
export interface BoardRow {
  username: string;
  place: number;
  shared: boolean;
  gear: number;
  hearts: number;
  /** Finished after the island's day had closed. */
  late: boolean;
}

/** Where to find today's island, offered on an older one. */
export interface TodayLink {
  number: number;
  name: string;
  url: string;
}

export interface ResultsView {
  island: IslandSummary;
  /** Official runs finished on this island. */
  played: number;
  leaderboard: BoardRow[];
  /** The player's own entry, with their route and their position on the leaderboard if it is in the top 100. */
  yours: (BoardRow & { route: Cell[]; rank: number | null }) | null;
  /** Landings per square. Null until the player has finished their official run. */
  landings: number[] | null;
  /** The recorded winner, once the day is closed. */
  winner: { username: string; gear: number } | null;
  stats: { streak: number; runs: number; wins: number };
  /** Null on today's own island, and until today's post exists. */
  today: TodayLink | null;
  /** The player has posted this result as a comment. */
  commented: boolean;
  /** Where that comment is. Null if it was not posted, or its address was not kept. */
  commentUrl: string | null;
}

/** What the post shows in the feed, before the game is opened. */
export interface StartCard {
  island: IslandSummary;
  played: number;
  loggedIn: boolean;
  /** The visitor's finished official run on this island. */
  yours: BoardRow | null;
  /** The visitor has started their official run and not finished it. */
  inProgress: boolean;
  /** The recorded winner of the island before this one. */
  yesterday: { username: string; gear: number } | null;
  streak: number;
  /** Null on today's own island, and until today's post exists. */
  today: TodayLink | null;
}

export interface MoveRequest {
  round: number;
  cell: number;
  practice?: boolean;
}

export type ApiErrorCode = 'login' | 'no-island' | 'bad-request' | 'state' | 'illegal' | 'server';

export interface ApiError {
  error: { code: ApiErrorCode; message: string };
}
