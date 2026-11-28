import { describe, expect, it } from 'vitest';
import { newMatch, resolveRound, type MatchState } from './engine/match';
import { flatIsland, smallConfig } from './engine/testing';
import { boardView, roundView } from './view';

const CRATES = [
  { round: 1, cell: 17, gear: 3 },
  { round: 2, cell: 10, gear: 4 },
  { round: 3, cell: 25, gear: 5 },
];

function at(state: MatchState, overrides: Partial<MatchState>): MatchState {
  return { ...state, ...overrides };
}

describe('boardView', () => {
  it('shows an empty board with every square open before landing', () => {
    const view = boardView(newMatch(flatIsland({ 16: 2 }), smallConfig(3)), 0);
    expect(view.round).toBe(0);
    expect(view.finished).toBe(false);
    expect(view.zone).toBe(99);
    expect(view.legal).toHaveLength(49);
    expect(view.squares).toHaveLength(49);
    expect(view.squares.every(square => square.players === 0 && square.strongestOther === null)).toBe(true);
    expect(view.squares[16]).toEqual({ cell: 16, ground: 2, players: 0, strongestOther: null });
    expect(view.you).toEqual({ position: -1, gear: 0, hearts: 2, standing: true });
    expect(view.standing).toBe(3);
    expect(view.players).toBe(3);
    expect(view.lastSquare).toBe(24);
  });

  it('counts players on each square and reports the strongest of the others', () => {
    const state = resolveRound(newMatch(flatIsland({ 16: 2 }), smallConfig(3)), [16, 16, 30]).state;
    expect(boardView(state, 0).squares[16]).toEqual({ cell: 16, ground: 0, players: 2, strongestOther: 1 });
    expect(boardView(state, 0).squares[30]).toEqual({ cell: 30, ground: 0, players: 1, strongestOther: 0 });
    expect(boardView(state, 2).squares[30]).toEqual({ cell: 30, ground: 0, players: 1, strongestOther: null });
    expect(boardView(state, 0).you).toEqual({ position: 16, gear: 1, hearts: 2, standing: true });
  });

  it('leaves the viewer out of the strongest figure', () => {
    const state = at(newMatch(flatIsland(), smallConfig(2)), { round: 1, position: [16, 16], gear: [5, 1] });
    expect(boardView(state, 0).squares[16]!.strongestOther).toBe(1);
    expect(boardView(state, 1).squares[16]!.strongestOther).toBe(5);
  });

  it('does not count a player who is out', () => {
    const state = at(newMatch(flatIsland(), smallConfig(3)), { round: 2, position: [16, 16, 17], gear: [0, 9, 0], outRound: [-1, 1, -1] });
    const view = boardView(state, 0);
    expect(view.squares[16]).toMatchObject({ players: 1, strongestOther: null });
    expect(view.standing).toBe(2);
  });

  it('shows only the crates landing this round or the next', () => {
    const fresh = newMatch(flatIsland({}, CRATES), smallConfig(1));
    const roundsShown = (round: number) => boardView(at(fresh, { round, position: [24] }), 0).crates.map(crate => crate.round);
    expect(boardView(fresh, 0).crates.map(crate => crate.round)).toEqual([1]);
    expect(roundsShown(1)).toEqual([1, 2]);
    expect(roundsShown(2)).toEqual([2, 3]);
    expect(roundsShown(3)).toEqual([3]);
    expect(roundsShown(4)).toEqual([]);
  });

  it('hides gear but still counts players under fog', () => {
    const state = at(newMatch(flatIsland(), smallConfig(2, { fog: true })), { round: 1, position: [16, 16], gear: [1, 5] });
    const view = boardView(state, 0);
    expect(view.fog).toBe(true);
    expect(view.squares[16]).toMatchObject({ players: 2, strongestOther: null });
  });

  it('reports a finished match with no moves left', () => {
    const view = boardView(at(newMatch(flatIsland(), smallConfig(1)), { round: 5, position: [24] }), 0);
    expect(view.finished).toBe(true);
    expect(view.legal).toEqual([]);
    expect(view.zone).toBe(0);
  });

  it('reports a player who is out as not standing with no moves', () => {
    const view = boardView(at(newMatch(flatIsland(), smallConfig(2)), { round: 2, position: [16, 17], hearts: [0, 2], outRound: [1, -1] }), 0);
    expect(view.you.standing).toBe(false);
    expect(view.legal).toEqual([]);
  });

  it('carries no seed', () => {
    const text = JSON.stringify(boardView(newMatch(flatIsland({}, CRATES), smallConfig(2)), 0));
    expect(text).not.toContain('seed');
    expect(text).not.toContain('crateSeed');
  });
});

describe('roundView', () => {
  const clash = () => {
    const landed = resolveRound(newMatch(flatIsland({ 16: 2, 17: 1 }), smallConfig(2)), [16, 18]).state;
    return resolveRound(landed, [17, 17]);
  };

  it('lists everyone on the player\'s square with what happened to each', () => {
    expect(roundView(clash(), 1)).toEqual({
      round: 1,
      cell: 17,
      prize: 1,
      roster: [
        { seat: 0, gearBefore: 2, gained: 1, hurt: false, out: false },
        { seat: 1, gearBefore: 0, gained: 0, hurt: true, out: false },
      ],
      crates: [],
    });
  });

  it('puts the viewing player first among players level on gear', () => {
    const result = resolveRound(newMatch(flatIsland({ 10: 2 }), smallConfig(3)), [10, 10, 10]);
    expect(roundView(result, 2).roster.map(entry => entry.seat)).toEqual([2, 0, 1]);
    expect(roundView(result, 0).roster.map(entry => entry.seat)).toEqual([0, 1, 2]);
    expect(roundView(result, 2).roster[0]).toEqual({ seat: 2, gearBefore: 0, gained: 1, hurt: false, out: false });
  });

  it('marks a player whose last heart went this round as out', () => {
    const landed = resolveRound(newMatch(flatIsland({ 16: 2 }), smallConfig(2, { hearts: 1 })), [16, 18]).state;
    const view = roundView(resolveRound(landed, [17, 17]), 1);
    expect(view.roster.find(entry => entry.seat === 1)).toMatchObject({ hurt: true, out: true });
  });

  it('shows nothing of the square for a player who was already out', () => {
    const landed = resolveRound(newMatch(flatIsland({ 16: 2 }), smallConfig(2, { hearts: 1 })), [16, 18]).state;
    const out = resolveRound(landed, [17, 17]).state;
    expect(roundView(resolveRound(out, [17, null]), 1)).toEqual({ round: 2, cell: null, prize: 0, roster: [], crates: [] });
  });

  it('reports who took each crate that landed', () => {
    const island = flatIsland({}, [{ round: 1, cell: 17, gear: 3 }]);
    const landed = resolveRound(newMatch(island, smallConfig(2)), [16, 30]).state;
    expect(roundView(resolveRound(landed, [17, 30]), 1).crates).toEqual([{ cell: 17, gear: 3, takers: [0], contenders: 1 }]);
    expect(roundView(resolveRound(landed, [16, 30]), 1).crates).toEqual([{ cell: 17, gear: 3, takers: [], contenders: 0 }]);
  });

  it('still shows gear in the roster under fog', () => {
    const landed = resolveRound(newMatch(flatIsland({ 16: 2, 17: 1 }), smallConfig(2, { fog: true })), [16, 18]).state;
    expect(roundView(resolveRound(landed, [17, 17]), 1).roster[0]).toMatchObject({ seat: 0, gearBefore: 2 });
  });
});
