import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG, configFor } from './config';
import { CELL_COUNT, colOf, distance, rowOf } from './grid';
import { inZone, makeIsland } from './island';

const SEEDS = Array.from({ length: 300 }, (_, index) => index + 1);

describe('makeIsland', () => {
  it('puts the last square in the inner 3x3 with no gear on it', () => {
    for (const seed of SEEDS) {
      const island = makeIsland(seed, seed + 5000, DEFAULT_CONFIG);
      expect([2, 3, 4]).toContain(colOf(island.lastSquare));
      expect([2, 3, 4]).toContain(rowOf(island.lastSquare));
      expect(island.ground[island.lastSquare]).toBe(0);
    }
  });

  it('gives every square 0, 1 or 2 gear', () => {
    for (const seed of SEEDS) {
      const island = makeIsland(seed, seed + 5000, DEFAULT_CONFIG);
      expect(island.ground).toHaveLength(CELL_COUNT);
      expect(island.ground.every(gear => gear === 0 || gear === 1 || gear === 2)).toBe(true);
    }
  });

  it('leaves about 30% of squares empty', () => {
    let empty = 0;
    for (const seed of SEEDS) empty += makeIsland(seed, seed + 5000, DEFAULT_CONFIG).ground.filter(gear => gear === 0).length;
    const share = empty / (SEEDS.length * CELL_COUNT);
    expect(share).toBeGreaterThan(0.26);
    expect(share).toBeLessThan(0.36);
  });

  it('lands a +3, +4 and +5 crate on moves 1, 2 and 3, each on the outer ring of its zone', () => {
    for (const seed of SEEDS) {
      const island = makeIsland(seed, seed + 5000, DEFAULT_CONFIG);
      expect(island.crates.map(crate => crate.round)).toEqual([1, 2, 3]);
      expect(island.crates.map(crate => crate.gear)).toEqual([3, 4, 5]);
      for (const crate of island.crates) {
        expect(crate.cell).toBeGreaterThanOrEqual(0);
        expect(crate.cell).toBeLessThan(CELL_COUNT);
        expect(distance(crate.cell, island.lastSquare)).toBe(DEFAULT_CONFIG.zone[crate.round]);
      }
    }
  });

  it('keeps each crate at least 3 squares from the one before, even with the last square in a corner of the inner 3x3', () => {
    const corners = new Set<number>();
    for (const seed of SEEDS) {
      const island = makeIsland(seed, seed + 5000, DEFAULT_CONFIG);
      const [first, second, third] = island.crates;
      expect(distance(first!.cell, second!.cell)).toBeGreaterThanOrEqual(3);
      expect(distance(second!.cell, third!.cell)).toBeGreaterThanOrEqual(3);
      if (colOf(island.lastSquare) !== 3 && rowOf(island.lastSquare) !== 3) corners.add(island.lastSquare);
    }
    expect(corners.size).toBe(4);
  });

  it('draws crates from their own seed, so the visible ground does not give them away', () => {
    const layouts = new Set<string>();
    for (let crateSeed = 1; crateSeed <= 60; crateSeed++) {
      const island = makeIsland(7, crateSeed, DEFAULT_CONFIG);
      expect(island.ground).toEqual(makeIsland(7, 1, DEFAULT_CONFIG).ground);
      expect(island.lastSquare).toBe(makeIsland(7, 1, DEFAULT_CONFIG).lastSquare);
      layouts.add(island.crates.map(crate => crate.cell).join(','));
    }
    expect(layouts.size).toBeGreaterThan(30);
  });

  it('builds the same island from the same seed and a different one from another seed', () => {
    expect(makeIsland(7, 70, DEFAULT_CONFIG)).toEqual(makeIsland(7, 70, DEFAULT_CONFIG));
    expect(makeIsland(7, 70, DEFAULT_CONFIG).ground).not.toEqual(makeIsland(8, 70, DEFAULT_CONFIG).ground);
    expect(makeIsland(7, 70, DEFAULT_CONFIG)).toMatchObject({ seed: 7, crateSeed: 70 });
  });

  it('lands two spaced crates on move 2 for the double-drop twist', () => {
    const config = configFor('double-drop');
    for (const seed of SEEDS) {
      const island = makeIsland(seed, seed + 5000, config);
      expect(island.crates.map(crate => crate.round)).toEqual([1, 2, 2, 3]);
      expect(new Set(island.crates.map(crate => crate.cell)).size).toBe(4);
      expect(distance(island.crates[1]!.cell, island.crates[2]!.cell)).toBeGreaterThanOrEqual(3);
    }
  });
});

describe('inZone', () => {
  const island = makeIsland(11, 12, DEFAULT_CONFIG);
  const oneAway = Array.from({ length: CELL_COUNT }, (_, cell) => cell).find(cell => distance(cell, island.lastSquare) === 1)!;

  it('allows only the last square in the last round', () => {
    expect(inZone(island, DEFAULT_CONFIG, island.lastSquare, 4)).toBe(true);
    expect(inZone(island, DEFAULT_CONFIG, oneAway, 4)).toBe(false);
  });

  it('allows a square one step away on move 3', () => {
    expect(inZone(island, DEFAULT_CONFIG, oneAway, 3)).toBe(true);
  });

  it('allows every square when landing', () => {
    for (let cell = 0; cell < CELL_COUNT; cell++) expect(inZone(island, DEFAULT_CONFIG, cell, 0)).toBe(true);
  });
});
