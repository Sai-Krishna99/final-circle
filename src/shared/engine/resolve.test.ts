import { describe, expect, it } from 'vitest';
import { IllegalMoveError, isStanding, legalMoves, newMatch, resolveRound, type MatchState } from './match';
import { flatIsland, smallConfig } from './testing';

/** Plays the given rounds in order and returns the state after the last one. */
function play(state: MatchState, ...rounds: (number | null)[][]): MatchState {
  return rounds.reduce((current, choices) => resolveRound(current, choices).state, state);
}

describe('resolveRound: who gets the gear', () => {
  it('gives a player alone on a square all the gear there', () => {
    const result = resolveRound(newMatch(flatIsland({ 10: 2 }), smallConfig(2)), [10, 30]);
    expect(result.round).toBe(0);
    expect(result.state.gear).toEqual([2, 0]);
    expect(result.state.ground[10]).toBe(0);
    expect(result.state.hearts).toEqual([2, 2]);
    expect(result.state.round).toBe(1);
    expect(result.state.position).toEqual([10, 30]);
    expect(result.squares).toEqual([
      { cell: 10, players: [0], gearBefore: [0], prize: 2, takers: [0], share: 2, hurt: [] },
      { cell: 30, players: [1], gearBefore: [0], prize: 0, takers: [], share: 0, hurt: [] },
    ]);
  });

  it('gives a shared square to the single strongest player and costs the rest a heart', () => {
    const landed = play(newMatch(flatIsland({ 16: 2, 17: 1 }), smallConfig(2)), [16, 18]);
    const result = resolveRound(landed, [17, 17]);
    expect(result.state.gear).toEqual([3, 0]);
    expect(result.state.hearts).toEqual([2, 1]);
    expect(result.squares).toEqual([{ cell: 17, players: [0, 1], gearBefore: [2, 0], prize: 1, takers: [0], share: 1, hurt: [1] }]);
  });

  it('splits the gear between players tied for strongest, rounding each share up', () => {
    const result = resolveRound(newMatch(flatIsland({ 10: 2 }), smallConfig(3)), [10, 10, 10]);
    expect(result.state.gear).toEqual([1, 1, 1]);
    expect(result.state.ground[10]).toBe(0);
    expect(result.state.hearts).toEqual([2, 2, 2]);
    expect(result.squares[0]).toMatchObject({ takers: [0, 1, 2], share: 1, hurt: [] });
  });

  it('hands every tied player a share even when that is more gear than was there', () => {
    const result = resolveRound(newMatch(flatIsland({ 10: 2 }), smallConfig(5)), [10, 10, 10, 10, 10]);
    expect(result.state.gear).toEqual([1, 1, 1, 1, 1]);
    expect(result.state.ground[10]).toBe(0);
  });

  it('costs a weaker player a heart when the strongest are tied', () => {
    const landed = play(newMatch(flatIsland({ 16: 2, 18: 2, 17: 3 }), smallConfig(3)), [16, 18, 10]);
    const result = resolveRound(landed, [17, 17, 17]);
    expect(result.state.gear).toEqual([4, 4, 0]);
    expect(result.state.hearts).toEqual([2, 2, 1]);
    expect(result.squares[0]).toMatchObject({ prize: 3, takers: [0, 1], share: 2, hurt: [2] });
  });

  it('changes nothing when tied players share an empty square', () => {
    const result = resolveRound(newMatch(flatIsland(), smallConfig(2)), [5, 5]);
    expect(result.state.gear).toEqual([0, 0]);
    expect(result.state.hearts).toEqual([2, 2]);
    expect(result.squares[0]).toMatchObject({ prize: 0, takers: [], share: 0, hurt: [] });
  });
});

describe('resolveRound: going out', () => {
  const oneHeart = () => play(newMatch(flatIsland({ 16: 2 }), smallConfig(2, { hearts: 1 })), [16, 18], [17, 17]);

  it('puts a player with no hearts left out from that round', () => {
    const state = oneHeart();
    expect(state.hearts).toEqual([1, 0]);
    expect(state.outRound).toEqual([-1, 1]);
    expect(isStanding(state, 1)).toBe(false);
    expect(legalMoves(state, 1)).toEqual([]);
  });

  it('ignores whatever is passed for a player who is out', () => {
    for (const ignored of [3, null, 99]) {
      const result = resolveRound(oneHeart(), [17, ignored]);
      expect(result.squares).toEqual([{ cell: 17, players: [0], gearBefore: [2], prize: 0, takers: [], share: 0, hurt: [] }]);
      expect(result.state.position[1]).toBe(17);
    }
  });
});

describe('resolveRound: crates', () => {
  const crateIsland = () => flatIsland({ 17: 1 }, [{ round: 1, cell: 17, gear: 3 }]);

  it('adds a crate to its square in the round it lands', () => {
    const result = resolveRound(play(newMatch(crateIsland(), smallConfig(1)), [16]), [17]);
    expect(result.state.gear).toEqual([4]);
    expect(result.squares[0]).toMatchObject({ prize: 4, takers: [0], share: 4 });
  });

  it('leaves an untouched crate on the ground', () => {
    expect(play(newMatch(crateIsland(), smallConfig(1)), [16], [16]).ground[17]).toBe(4);
  });

  it('does not put a crate on the ground before its round', () => {
    expect(play(newMatch(crateIsland(), smallConfig(1)), [16]).ground[17]).toBe(1);
  });
});

describe('resolveRound: rejected rounds', () => {
  const landedOn = (cell: number) => play(newMatch(flatIsland(), smallConfig(1)), [cell]);

  it('rejects a move two squares away', () => {
    expect(() => resolveRound(landedOn(16), [18])).toThrow(IllegalMoveError);
  });

  it('rejects a move outside the zone', () => {
    expect(() => resolveRound(play(landedOn(8), [8]), [0])).toThrow(IllegalMoveError);
  });

  it('rejects a landing square that is not on the board', () => {
    for (const cell of [-1, 49, 2.5]) {
      expect(() => resolveRound(newMatch(flatIsland(), smallConfig(1)), [cell])).toThrow(IllegalMoveError);
    }
  });

  it('rejects a missing choice for a standing player', () => {
    expect(() => resolveRound(newMatch(flatIsland(), smallConfig(2)), [10, null])).toThrow(IllegalMoveError);
  });

  it('rejects a choice list with a hole where a standing player\'s choice should be', () => {
    const choices = new Array<number | null>(2);
    choices[0] = 10;
    const state = newMatch(flatIsland(), smallConfig(2));
    expect(() => resolveRound(state, choices)).toThrow(IllegalMoveError);
  });

  it('rejects a choice list of the wrong length', () => {
    expect(() => resolveRound(newMatch(flatIsland(), smallConfig(2)), [10])).toThrow(IllegalMoveError);
    expect(() => resolveRound(newMatch(flatIsland(), smallConfig(2)), [10, 11, 12])).toThrow(IllegalMoveError);
  });

  it('rejects anything but the last square in the last round', () => {
    const state = play(landedOn(24), [24], [24], [24]);
    expect(state.round).toBe(4);
    expect(() => resolveRound(state, [23])).toThrow(IllegalMoveError);
    expect(resolveRound(state, [24]).state.round).toBe(5);
  });

  it('rejects any round once the match is finished', () => {
    const finished = play(landedOn(24), [24], [24], [24], [24]);
    expect(() => resolveRound(finished, [24])).toThrow(IllegalMoveError);
  });

  it('applies nothing when one choice in the round is illegal', () => {
    const state = play(newMatch(flatIsland({ 17: 2 }), smallConfig(2)), [16, 18]);
    const before = JSON.stringify(state);
    expect(() => resolveRound(state, [17, 40])).toThrow(IllegalMoveError);
    expect(JSON.stringify(state)).toBe(before);
  });
});

describe('resolveRound: state handling', () => {
  const midMatch = () => play(newMatch(flatIsland({ 16: 2, 17: 1, 18: 1 }, [{ round: 1, cell: 17, gear: 3 }]), smallConfig(3)), [16, 18, 18]);

  it('does not change the state it is given', () => {
    const state = midMatch();
    const before = JSON.stringify(state);
    resolveRound(state, [17, 17, 18]);
    expect(JSON.stringify(state)).toBe(before);
  });

  it('gives the same result from a state that was stored as JSON and read back', () => {
    const state = midMatch();
    const restored = JSON.parse(JSON.stringify(state)) as MatchState;
    expect(resolveRound(restored, [17, 17, 18])).toEqual(resolveRound(state, [17, 17, 18]));
  });

  it('finishes after five rounds', () => {
    const state = play(newMatch(flatIsland(), smallConfig(2)), [16, 32], [17, 31], [17, 31], [24, 24], [24, 24]);
    expect(state.round).toBe(5);
  });
});
