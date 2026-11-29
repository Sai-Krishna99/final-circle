import { describe, expect, it } from 'vitest';
import { centre } from './boardModel';
import { terrain } from './terrain';

describe('terrain', () => {
  it('draws the same island for the same seed', () => {
    expect(terrain('2026-12-01', 18)).toEqual(terrain('2026-12-01', 18));
  });

  it('draws a different island for a different seed', () => {
    expect(terrain('2026-12-01', 18)).not.toEqual(terrain('2026-12-02', 18));
  });

  it('centres the filled bands on the last square, widest first', () => {
    const bands = terrain('2026-12-01', 18).filter(ring => ring.band !== null && ring.index).slice(0, 3);
    expect(bands.map(ring => ring.band)).toEqual([1, 2, 3]);
    const middle = centre(18);
    for (const ring of bands) {
      expect(ring.left + ring.width / 2).toBeCloseTo(middle.x, 5);
      expect(ring.top + ring.height / 2).toBeCloseTo(middle.y, 5);
    }
    expect(bands[0]!.width).toBeGreaterThan(bands[1]!.width);
    expect(bands[1]!.width).toBeGreaterThan(bands[2]!.width);
  });

  it('still draws an island when there is no last square to centre on', () => {
    expect(terrain('2026-12-01', null).length).toBeGreaterThan(6);
  });
});
