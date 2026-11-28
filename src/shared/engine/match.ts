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
