import { LAST_ROUND, ROUNDS, type GameConfig } from './config';
import { CELL_COUNT, reachable, type Cell } from './grid';
import { inZone, type Island } from './island';

/** Everything about a match in progress. Plain JSON, so it can be stored and restored as-is. */
export interface MatchState {
  island: Island;
  config: GameConfig;
  /** The next round to resolve, 0-5. 5 means the match is finished. */
  round: number;
  /** Each player's square, -1 before landing. */
  position: Cell[];
  gear: number[];
  hearts: number[];
  /** The round each player went out, -1 while standing. */
  outRound: number[];
  /** Gear on each square now. */
  ground: number[];
}

export function newMatch(island: Island, config: GameConfig): MatchState {
  const perPlayer = (value: number): number[] => new Array<number>(config.players).fill(value);
  return {
    island,
    config,
    round: 0,
    position: perPlayer(-1),
    gear: perPlayer(0),
    hearts: perPlayer(config.hearts),
    outRound: perPlayer(-1),
    ground: [...island.ground],
  };
}

export function isStanding(state: MatchState, player: number): boolean {
  return state.outRound[player] === -1;
}

export function legalMoves(state: MatchState, player: number): Cell[] {
  if (state.round >= ROUNDS || !isStanding(state, player)) return [];
  if (state.round === 0) return Array.from({ length: CELL_COUNT }, (_, cell) => cell);
  if (state.round === LAST_ROUND) return [state.island.lastSquare];
  return reachable(state.position[player] as Cell).filter(cell => inZone(state.island, state.config, cell, state.round));
}

/** What happened on one occupied square in a round. */
export interface SquareResult {
  cell: Cell;
  /** Players on the square, ascending. */
  players: number[];
  /** Gear each of those players held before the round, in the same order. */
  gearBefore: number[];
  /** Gear on the square as the round resolved, crates included. */
  prize: number;
  /** Players who gained gear here. */
  takers: number[];
  /** Gear each taker gained. */
  share: number;
  /** Players who lost a heart here. */
  hurt: number[];
}

export interface RoundResult {
  round: number;
  /** Occupied squares only, ascending by square. */
  squares: SquareResult[];
  state: MatchState;
}

export class IllegalMoveError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'IllegalMoveError';
  }
}

function checkChoices(state: MatchState, choices: readonly (Cell | null)[]): void {
  if (state.round >= ROUNDS) throw new IllegalMoveError('The match is finished.');
  if (choices.length !== state.config.players) {
    throw new IllegalMoveError(`Expected ${state.config.players} choices, got ${choices.length}.`);
  }
  for (let player = 0; player < state.config.players; player++) {
    if (!isStanding(state, player)) continue;
    const choice = choices[player];
    if (choice == null || !legalMoves(state, player).includes(choice)) {
      throw new IllegalMoveError(`Player ${player} cannot choose ${choice} in round ${state.round}.`);
    }
  }
}

function playersBySquare(state: MatchState, choices: readonly (Cell | null)[]): Map<Cell, number[]> {
  const bySquare = new Map<Cell, number[]>();
  for (let player = 0; player < state.config.players; player++) {
    if (!isStanding(state, player)) continue;
    const cell = choices[player] as Cell;
    bySquare.set(cell, [...(bySquare.get(cell) ?? []), player]);
  }
  return bySquare;
}

function settleSquare(cell: Cell, players: number[], gear: readonly number[], prize: number): SquareResult {
  const gearBefore = players.map(player => gear[player] as number);
  const most = Math.max(...gearBefore);
  const strongest = players.filter((_, index) => gearBefore[index] === most);
  const share = Math.ceil(prize / strongest.length);
  return {
    cell,
    players,
    gearBefore,
    prize,
    takers: share > 0 ? strongest : [],
    share,
    hurt: players.filter((_, index) => (gearBefore[index] as number) < most),
  };
}

/**
 * Resolves the next round. `choices[player]` is the square that player moves to; the entry for a
 * player who is out is ignored. Throws IllegalMoveError, changing nothing, if any standing player's
 * choice is missing or not allowed.
 */
export function resolveRound(state: MatchState, choices: readonly (Cell | null)[]): RoundResult {
  checkChoices(state, choices);
  const round = state.round;
  const ground = [...state.ground];
  for (const crate of state.island.crates) {
    if (crate.round === round) ground[crate.cell] = (ground[crate.cell] as number) + crate.gear;
  }

  const position = [...state.position];
  const gear = [...state.gear];
  const hearts = [...state.hearts];
  const outRound = [...state.outRound];
  const bySquare = playersBySquare(state, choices);
  const squares = [...bySquare.keys()]
    .sort((a, b) => a - b)
    .map(cell => settleSquare(cell, bySquare.get(cell) as number[], state.gear, ground[cell] as number));

  for (const square of squares) {
    for (const player of square.players) position[player] = square.cell;
    for (const player of square.takers) gear[player] = (gear[player] as number) + square.share;
    if (square.takers.length > 0) ground[square.cell] = 0;
    for (const player of square.hurt) {
      hearts[player] = (hearts[player] as number) - 1;
      if (hearts[player] === 0) outRound[player] = round;
    }
  }

  return { round, squares, state: { ...state, round: round + 1, position, gear, hearts, outRound, ground } };
}
