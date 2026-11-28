import { describe, expect, it } from 'vitest';
import { cellAt, cellLabel, colOf, distance, reachable, rowOf } from './grid';

describe('grid', () => {
  it('labels squares from A1 to G7', () => {
    expect(cellLabel(0)).toBe('A1');
    expect(cellLabel(8)).toBe('B2');
    expect(cellLabel(48)).toBe('G7');
  });

  it('converts between a square number and its column and row', () => {
    expect(cellAt(3, 2)).toBe(17);
    expect(colOf(17)).toBe(3);
    expect(rowOf(17)).toBe(2);
  });

  it('counts a diagonal step as one', () => {
    expect(distance(0, 48)).toBe(6);
    expect(distance(0, 8)).toBe(1);
    expect(distance(24, 24)).toBe(0);
    expect(distance(0, 6)).toBe(6);
  });

  it('lists the square itself and its on-board neighbours in ascending order', () => {
    expect(reachable(0)).toEqual([0, 1, 7, 8]);
    expect(reachable(3)).toHaveLength(6);
    expect(reachable(24)).toEqual([16, 17, 18, 23, 24, 25, 30, 31, 32]);
  });
});
