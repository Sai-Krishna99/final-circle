import { ROUNDS } from '../../shared/engine/config';
import type { Cell } from '../../shared/engine/grid';
import { PERSONAS, houseChoice } from '../../shared/engine/house';
import { isStanding, legalMoves, newMatch, resolveRound, type MatchState, type RoundResult } from '../../shared/engine/match';
import { makeRng } from '../../shared/engine/rng';
import type { DailyIsland, Keyed } from './daily';
import type { RunRecord, Seat } from './store';

export interface Replay {
  /** states[0] is the fresh match, then one state per resolved round. */
  states: MatchState[];
  results: RoundResult[];
}

/** Identifies one run. Every house player draw in the run is keyed from it. */
export function runKey(run: RunRecord): string {
  return `${run.islandId}:${run.userId}:${run.practice ? 'practice' : 'official'}:${run.startedAt}`;
}

function seatChoice(seat: Seat, index: number, state: MatchState, run: RunRecord, keyed: Keyed): Cell | null {
  if (!isStanding(state, index)) return null;
  if (seat.kind === 'you') return run.choices[state.round] ?? null;
  const rng = makeRng(keyed(`move:${runKey(run)}:${state.round}:${index}`));
  if (seat.kind === 'house') return houseChoice(state, index, PERSONAS[seat.persona], rng);
  const recorded = seat.route[state.round];
  if (recorded !== undefined && legalMoves(state, index).includes(recorded)) return recorded;
  return houseChoice(state, index, PERSONAS.steady, rng);
}

/**
 * Rebuilds a match from a stored run. It resolves every round the player has chosen for, and, once
 * the player is out, every remaining round. Throws IllegalMoveError if a stored choice is not legal.
 */
export function replay(run: RunRecord, daily: DailyIsland, keyed: Keyed): Replay {
  let state = newMatch(daily.island, { ...daily.config, players: run.seats.length });
  const states = [state];
  const results: RoundResult[] = [];
  while (state.round < ROUNDS && (!isStanding(state, 0) || run.choices.length > state.round)) {
    const current = state;
    const result = resolveRound(current, run.seats.map((seat, index) => seatChoice(seat, index, current, run, keyed)));
    results.push(result);
    states.push(result.state);
    state = result.state;
  }
  return { states, results };
}
