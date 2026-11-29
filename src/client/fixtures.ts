import type { GameConfig } from '../shared/engine/config';
import { makeIsland } from '../shared/engine/island';
import { legalMoves, newMatch, resolveRound } from '../shared/engine/match';
import { smallConfig } from '../shared/engine/testing';
import type { RunSnapshot, SeatName } from '../shared/protocol';
import { boardView, roundView, type RoundView } from '../shared/view';

/** Runs built with the real rules, for rendering screens in tests. Not used by the app. */

export const SEATS: SeatName[] = [
  { name: 'you', house: false },
  { name: 'ann', house: false },
  { name: 'House Heron', house: true },
  { name: 'bob', house: false },
  { name: 'House Teal', house: true },
  { name: 'cat', house: false },
];

/** A six-player run after the given number of rounds. Seats 0 to 2 land together, so the first round has a roster. */
export function runAfter(rounds: number, overrides: Partial<RunSnapshot> = {}, rules: Partial<GameConfig> = {}): RunSnapshot {
  const config = smallConfig(SEATS.length, rules);
  const island = makeIsland(11, 12, config);
  let state = newMatch(island, config);
  const views: RoundView[] = [];
  for (let round = 0; round < rounds; round++) {
    const current = state;
    const choices = current.position.map((_, player) => {
      const legal = legalMoves(current, player);
      if (legal.length === 0) return null;
      if (round === 0) return player < 3 ? 10 : (legal[(player * 11) % legal.length] ?? null);
      return legal[(player * 5 + round) % legal.length] ?? null;
    });
    const result = resolveRound(current, choices);
    views.push(roundView(result, 0));
    state = result.state;
  }
  return {
    island: { id: '2026-12-04', number: 4, name: 'Stone Strand', twist: 'heavy-drop', lastSquare: island.lastSquare, hearts: config.hearts },
    practice: false,
    coach: false,
    seats: SEATS,
    board: boardView(state, 0),
    rounds: views,
    outcome: null,
    winner: null,
    ...overrides,
  };
}
