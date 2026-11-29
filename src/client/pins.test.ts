import { describe, expect, it } from 'vitest';
import { distance } from '../shared/engine/grid';
import { newMatch, type MatchState } from '../shared/engine/match';
import { flatIsland, smallConfig } from '../shared/engine/testing';
import { boardView } from '../shared/view';
import { nextPins, othersOn, pinSpot, type Pin } from './pins';

function board(position: number[], overrides: Partial<MatchState> = {}) {
  const fresh = newMatch(flatIsland(), smallConfig(position.length));
  return boardView({ ...fresh, round: 2, position, ...overrides }, 0);
}

const counts = (pins: Pin[]): number[] => {
  const perCell = new Array<number>(49).fill(0);
  for (const pin of pins) if (!pin.gone) perCell[pin.cell]!++;
  return perCell;
};

describe('othersOn', () => {
  it('counts the other players on each square, leaving the viewer out', () => {
    const others = othersOn(board([24, 24, 10, 10]));
    expect(others[24]).toBe(1);
    expect(others[10]).toBe(2);
    expect(others.reduce((sum, n) => sum + n, 0)).toBe(3);
  });
});

describe('nextPins', () => {
  it('places one pin per other player on a board seen for the first time', () => {
    const first = board([24, 10, 10, 30, 31]);
    const pins = nextPins([], first);
    expect(pins).toHaveLength(4);
    expect(counts(pins)).toEqual(othersOn(first));
    expect(new Set(pins.map(pin => pin.id)).size).toBe(4);
  });

  it('keeps every pin and moves it at most one square after a round', () => {
    const before = nextPins([], board([24, 10, 10, 30, 31]));
    const after = board([24, 11, 10, 31, 31]);
    const pins = nextPins(before, after);
    expect(counts(pins)).toEqual(othersOn(after));
    expect(pins.map(pin => pin.id)).toEqual(before.map(pin => pin.id));
    for (const pin of pins) expect(distance(pin.cell, before.find(old => old.id === pin.id)!.cell)).toBeLessThanOrEqual(1);
  });

  it('finds the chain of moves when the obvious pairing would strand a pin', () => {
    const before = nextPins([], board([24, 10, 11]));
    const pins = nextPins(before, board([24, 10, 9]));
    for (const pin of pins) expect(distance(pin.cell, before.find(old => old.id === pin.id)!.cell)).toBeLessThanOrEqual(1);
    expect(pins.every(pin => !pin.gone)).toBe(true);
  });

  it('fades a player who went out where they stood, then forgets them', () => {
    const before = nextPins([], board([24, 10, 10, 30]));
    const after = board([24, 10, 10, 30], { outRound: [-1, -1, 2, -1] });
    const pins = nextPins(before, after);
    expect(pins).toHaveLength(3);
    expect(pins.filter(pin => pin.gone)).toHaveLength(1);
    expect(pins.find(pin => pin.gone)!.cell).toBe(10);
    expect(counts(pins)).toEqual(othersOn(after));
    expect(nextPins(pins, after)).toHaveLength(2);
  });

  it('still ends with the right pins after a jump of several rounds', () => {
    const before = nextPins([], board([24, 0, 6, 42]));
    const after = board([24, 24, 24, 48], { outRound: [-1, -1, -1, 3] });
    expect(counts(nextPins(before, after))).toEqual(othersOn(after));
  });
});

describe('pinSpot', () => {
  it('puts a lone pin in the middle of its square', () => {
    expect(pinSpot(0, 1, false)).toEqual({ dx: 0, dy: 0 });
  });

  it('gives every pin in a crowd its own spot', () => {
    for (const besideYou of [false, true]) {
      for (let count = 1; count <= 9; count++) {
        const spots = Array.from({ length: count }, (_, index) => pinSpot(index, count, besideYou));
        expect(new Set(spots.map(spot => `${spot.dx},${spot.dy}`)).size).toBe(count);
      }
    }
  });

  it('keeps pins to the right of the player when they share a square', () => {
    for (let index = 0; index < 4; index++) expect(pinSpot(index, 4, true).dx).toBeGreaterThan(0);
  });
});
