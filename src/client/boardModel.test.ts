import { describe, expect, it } from 'vitest';
import { newMatch, type MatchState } from '../shared/engine/match';
import { flatIsland, smallConfig } from '../shared/engine/testing';
import { boardView } from '../shared/view';
import { bearing, cellModels, centre, sideBySide, squareLabel } from './boardModel';

const crates = [
  { round: 2, cell: 23, gear: 4 },
  { round: 2, cell: 23, gear: 2 },
  { round: 3, cell: 12, gear: 5 },
];
const island = flatIsland({ 16: 2 }, crates, 18);

function board(overrides: Partial<MatchState> = {}, fog = false) {
  const fresh = newMatch(island, smallConfig(4, { fog }));
  return boardView({ ...fresh, round: 2, position: [24, 23, 23, 24], gear: [3, 5, 1, 3], ...overrides }, 0);
}

describe('centre', () => {
  it('gives the middle of a square as a percentage of the map', () => {
    expect(centre(0).x).toBeCloseTo(100 / 14, 5);
    expect(centre(48).y).toBeCloseTo(100 - 100 / 14, 5);
  });
});

describe('cellModels', () => {
  const cells = cellModels(board(), 23, 3);

  it('describes all 49 squares with their label and corner', () => {
    expect(cells).toHaveLength(49);
    expect(cells[8]).toMatchObject({ cell: 8, label: 'B2' });
    expect(cells[8]!.x).toBeCloseTo(100 / 7, 5);
    expect(cells[8]!.y).toBeCloseTo(100 / 7, 5);
  });

  it('puts squares beyond the zone in the storm, and marks the ones that just closed', () => {
    expect(cells[0]).toMatchObject({ storm: true, stormNew: false });
    expect(cells[15]).toMatchObject({ storm: true, stormNew: true });
    expect(cells[16]).toMatchObject({ storm: false, stormNew: false });
  });

  it('marks nothing as just closed when there is no earlier board', () => {
    expect(cellModels(board(), null, null).some(cell => cell.stormNew)).toBe(false);
  });

  it('flags the squares the player may choose, the chosen one and the last square', () => {
    expect(cells[23]).toMatchObject({ legal: true, selected: true, last: false });
    expect(cells[25]).toMatchObject({ legal: true, selected: false });
    expect(cells[0]!.legal).toBe(false);
    expect(cells[18]!.last).toBe(true);
  });

  it('shows ground gear and adds up crates that share a square', () => {
    expect(cells[16]!.ground).toBe(2);
    expect(cells[23]).toMatchObject({ crateNow: 6, crateNext: null });
    expect(cells[12]).toMatchObject({ crateNow: null, crateNext: 5 });
    expect(cells[0]).toMatchObject({ crateNow: null, crateNext: null });
  });

  it('counts the other players on a square and flags anyone stronger than the viewer', () => {
    expect(cells[23]).toMatchObject({ others: 2, strongest: 5, stronger: true });
    expect(cells[24]).toMatchObject({ others: 1, strongest: 3, stronger: false });
    expect(cells[0]).toMatchObject({ others: 0, strongest: null, stronger: false });
  });

  it('hides gear under fog without calling anyone stronger', () => {
    const foggy = cellModels(board({}, true), null, null);
    expect(foggy[23]).toMatchObject({ others: 2, strongest: null, stronger: false });
  });

  it('counts everyone on the square once the viewer is out', () => {
    const out = cellModels(board({ outRound: [1, -1, -1, -1] }), null, null);
    expect(out[24]!.others).toBe(1);
  });
});

describe('bearing', () => {
  it('has no line to the square you are on', () => {
    expect(bearing(24, 24)).toBeNull();
  });

  it('points east, south and south-east with a length in map percent', () => {
    const step = 100 / 7;
    expect(bearing(24, 25)).toEqual({ length: step, angle: 0 });
    expect(bearing(24, 31)!.angle).toBeCloseTo(90, 5);
    const diagonal = bearing(24, 32)!;
    expect(diagonal.angle).toBeCloseTo(45, 5);
    expect(diagonal.length).toBeCloseTo(step * Math.SQRT2, 5);
  });
});

describe('sideBySide', () => {
  it('leaves a marker alone when it has its square to itself', () => {
    expect(sideBySide([30, 24, 17])).toEqual([0, 0, 0]);
  });

  it('sets markers that share a square next to each other, in order', () => {
    expect(sideBySide([10, 10, 17])).toEqual([-7, 7, 0]);
    expect(sideBySide([10, 17, 10, 10])).toEqual([-14, 0, 0, 14]);
  });
});

describe('squareLabel', () => {
  const cells = cellModels(board(), null, 3);

  it('says what is on a square, for someone who cannot see the map', () => {
    expect(squareLabel(cells[23]!, board())).toBe('C4. Crate of 6 lands this move. 2 players here, strongest has 5 gear. You can move here.');
    expect(squareLabel(cells[16]!, board())).toBe('C3. 2 gear on the ground. You can move here.');
    expect(squareLabel(cells[12]!, board())).toBe('F2. Crate of 5 lands next move.');
    expect(squareLabel(cells[24]!, board())).toBe('D4. 1 player here, strongest has 3 gear. You can move here.');
  });

  it('names the last square and the storm', () => {
    expect(squareLabel(cells[18]!, board())).toBe('E3. The last square. You can move here.');
    expect(squareLabel(cells[0]!, board())).toBe('A1. In the storm.');
  });

  it('gives only the count under fog', () => {
    const fogBoard = board({}, true);
    const foggy = cellModels(fogBoard, null, 3);
    expect(squareLabel(foggy[23]!, fogBoard)).toBe('C4. Crate of 6 lands this move. 2 players here. You can move here.');
  });
});

describe('squareLabel before landing', () => {
  it('says a square can be landed on', () => {
    const fresh = boardView(newMatch(island, smallConfig(4)), 0);
    expect(squareLabel(cellModels(fresh, null, null)[16]!, fresh)).toBe('C3. 2 gear on the ground. You can land here.');
  });
});
