import { describe, expect, it } from 'vitest';
import { isStanding, legalMoves, newMatch, type MatchState } from './match';
import { flatIsland, smallConfig } from './testing';

function at(round: number, position: number[], overrides: Partial<MatchState> = {}): MatchState {
  return { ...newMatch(flatIsland(), smallConfig(position.length)), round, position, ...overrides };
}

describe('newMatch', () => {
  it('starts everyone before landing with full hearts and no gear', () => {
    const state = newMatch(flatIsland({ 10: 2 }), smallConfig(3));
    expect(state.round).toBe(0);
    expect(state.position).toEqual([-1, -1, -1]);
    expect(state.gear).toEqual([0, 0, 0]);
    expect(state.hearts).toEqual([2, 2, 2]);
    expect(state.outRound).toEqual([-1, -1, -1]);
    expect(state.ground[10]).toBe(2);
  });

  it('copies the ground so the island is never changed', () => {
    const state = newMatch(flatIsland({ 10: 2 }), smallConfig(1));
    expect(state.ground).not.toBe(state.island.ground);
  });

  it('uses the hearts from the configuration', () => {
    expect(newMatch(flatIsland(), smallConfig(2, { hearts: 3 })).hearts).toEqual([3, 3]);
  });
});

describe('legalMoves', () => {
  it('allows landing anywhere', () => {
    expect(legalMoves(newMatch(flatIsland(), smallConfig(3)), 0)).toHaveLength(49);
  });

  it('allows the square itself and its neighbours inside the zone on move 1', () => {
    expect(legalMoves(at(1, [0]), 0)).toEqual([0, 1, 7, 8]);
  });

  it('drops squares outside the zone on move 2', () => {
    expect(legalMoves(at(2, [8]), 0)).toEqual([8, 9, 15, 16]);
    expect(legalMoves(at(2, [0]), 0)).toEqual([8]);
  });

  it('keeps players within one square of the last square on move 3', () => {
    expect(legalMoves(at(3, [16]), 0)).toEqual([16, 17, 23, 24]);
  });

  it('allows only the last square in the last round', () => {
    expect(legalMoves(at(4, [16, 32]), 0)).toEqual([24]);
    expect(legalMoves(at(4, [16, 32]), 1)).toEqual([24]);
  });

  it('gives a player who is out no moves', () => {
    const state = at(2, [8, 9], { outRound: [1, -1] });
    expect(legalMoves(state, 0)).toEqual([]);
    expect(isStanding(state, 0)).toBe(false);
    expect(isStanding(state, 1)).toBe(true);
  });

  it('gives nobody a move once the match is finished', () => {
    const state = at(5, [24, 24]);
    expect(legalMoves(state, 0)).toEqual([]);
    expect(legalMoves(state, 1)).toEqual([]);
  });
});
