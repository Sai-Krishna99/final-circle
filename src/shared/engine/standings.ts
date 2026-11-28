import { ROUNDS } from './config';
import type { MatchState } from './match';

export interface Placement {
  player: number;
  /** 1 is best. Players level on everything share a place, and the places after them are skipped. */
  place: number;
  shared: boolean;
}

/** How far a player got, their gear and their hearts: higher is better at each position. */
function strength(state: MatchState, player: number): [number, number, number] {
  const reached = state.outRound[player] === -1 ? ROUNDS : (state.outRound[player] as number);
  return [reached, state.gear[player] as number, state.hearts[player] as number];
}

function compare(a: readonly number[], b: readonly number[]): number {
  for (let index = 0; index < a.length; index++) {
    if (a[index] !== b[index]) return (b[index] as number) - (a[index] as number);
  }
  return 0;
}

/** Best first. Level players keep ascending player order. */
export function standings(state: MatchState): Placement[] {
  const players = state.outRound.map((_, player) => ({ player, strength: strength(state, player) }));
  players.sort((a, b) => compare(a.strength, b.strength) || a.player - b.player);
  return players.map(({ player, strength: own }, index) => {
    const level = players.filter(other => compare(own, other.strength) === 0);
    const place = 1 + players.findIndex(other => compare(own, other.strength) === 0);
    return { player, place: Math.min(place, index + 1), shared: level.length > 1 };
  });
}
