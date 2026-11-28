import { describe, expect, it } from 'vitest';
import { newMatch, type MatchState } from './match';
import { standings } from './standings';
import { flatIsland, smallConfig } from './testing';

function finished(outRound: number[], gear: number[], hearts: number[]): MatchState {
  return { ...newMatch(flatIsland(), smallConfig(outRound.length)), round: 5, outRound, gear, hearts };
}

describe('standings', () => {
  it('ranks by how far a player got, then gear, sharing a place when level', () => {
    expect(standings(finished([-1, -1, 3, 1], [5, 5, 9, 0], [2, 2, 0, 0]))).toEqual([
      { player: 0, place: 1, shared: true },
      { player: 1, place: 1, shared: true },
      { player: 2, place: 3, shared: false },
      { player: 3, place: 4, shared: false },
    ]);
  });

  it('puts a player still standing above one who went out with more gear', () => {
    expect(standings(finished([-1, 4], [0, 9], [1, 0]))[0]).toEqual({ player: 0, place: 1, shared: false });
  });

  it('puts a player who went out later above one who went out earlier', () => {
    expect(standings(finished([2, 3], [9, 0], [0, 0]))[0]).toEqual({ player: 1, place: 1, shared: false });
  });

  it('uses hearts to separate players level on gear', () => {
    expect(standings(finished([-1, -1], [4, 4], [1, 2]))).toEqual([
      { player: 1, place: 1, shared: false },
      { player: 0, place: 2, shared: false },
    ]);
  });

  it('gives everyone first place when everyone is level, in player order', () => {
    expect(standings(finished([-1, -1, -1], [0, 0, 0], [2, 2, 2]))).toEqual([
      { player: 0, place: 1, shared: true },
      { player: 1, place: 1, shared: true },
      { player: 2, place: 1, shared: true },
    ]);
  });

  it('skips places after a tie', () => {
    const places = standings(finished([-1, -1, -1], [7, 7, 2], [2, 2, 2])).map(placement => placement.place);
    expect(places).toEqual([1, 1, 3]);
  });

  it('ranks a match with a single player', () => {
    expect(standings(finished([-1], [3], [2]))).toEqual([{ player: 0, place: 1, shared: false }]);
  });
});
