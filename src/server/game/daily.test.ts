import { describe, expect, it } from 'vitest';
import { configFor } from '../../shared/engine/config';
import { FIRST_ISLAND, LAUNCH_TWISTS, closesAt, dailyIsland, dayNumber, islandIdAt, keyedWith, previousIslandId } from './daily';

const keyed = keyedWith('test-secret');

function addDays(islandId: string, days: number): string {
  return islandIdAt(Date.parse(`${islandId}T00:00:00Z`) + days * 86_400_000);
}

describe('keyedWith', () => {
  it('returns the first four bytes of HMAC-SHA256 as an unsigned number', () => {
    expect(keyedWith('key')('The quick brown fox jumps over the lazy dog')).toBe(4156326900);
    expect(keyed('ground:2026-12-01')).toBe(4114709393);
    expect(keyed('crates:2026-12-01')).toBe(2751540149);
  });
});

describe('island dates', () => {
  it('names an island by its UTC date', () => {
    expect(islandIdAt(Date.UTC(2026, 11, 8, 23, 59, 59))).toBe('2026-12-08');
    expect(islandIdAt(Date.UTC(2026, 11, 9, 0, 0, 0))).toBe('2026-12-09');
  });

  it('numbers islands from the first one', () => {
    expect(FIRST_ISLAND).toBe('2026-12-01');
    expect(dayNumber('2026-12-01')).toBe(1);
    expect(dayNumber('2026-12-08')).toBe(8);
    expect(dayNumber('2026-11-30')).toBe(0);
  });

  it('numbers islands from a given first island', () => {
    expect(dayNumber('2026-11-29', '2026-11-29')).toBe(1);
    expect(dayNumber('2026-12-08', '2026-11-29')).toBe(10);
    expect(dailyIsland(keyed, '2026-12-08', undefined, '2026-11-29').number).toBe(10);
    expect(dailyIsland(keyed, '2026-12-08', undefined, '2026-11-29').twist).toBe('rich-island');
  });

  it('closes an island at the start of the next UTC day', () => {
    expect(closesAt('2026-12-08')).toBe(Date.UTC(2026, 11, 9));
  });

  it('finds the day before, across a month boundary', () => {
    expect(previousIslandId('2026-12-02')).toBe('2026-12-01');
    expect(previousIslandId('2026-12-01')).toBe('2026-11-30');
  });

  it('rejects an id that is not a real date', () => {
    for (const id of ['2026-13-01', '2026-02-30', 'today', '2026-12-1', '']) {
      expect(() => dayNumber(id), id).toThrow(Error);
      expect(() => dailyIsland(keyed, id), id).toThrow(Error);
    }
  });
});

describe('dailyIsland', () => {
  it('builds the island from keyed seeds', () => {
    const day = dailyIsland(keyed, '2026-12-01');
    expect(day).toMatchObject({ id: '2026-12-01', number: 1, twist: 'none' });
    expect(day.island.seed).toBe(4114709393);
    expect(day.island.crateSeed).toBe(2751540149);
  });

  it('rotates through the launch twists', () => {
    expect(LAUNCH_TWISTS).toEqual(['none', 'rich-island', 'heavy-drop', 'three-hearts', 'fog', 'double-drop']);
    expect(LAUNCH_TWISTS.filter(twist => twist !== 'none')).toHaveLength(5);
    const twistOn = (id: string) => dailyIsland(keyed, id).twist;
    expect(['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07', '2026-12-08'].map(twistOn)).toEqual([
      'none', 'rich-island', 'heavy-drop', 'three-hearts', 'fog', 'double-drop', 'none', 'rich-island',
    ]);
    expect(twistOn('2026-11-30')).toBe('double-drop');
  });

  it('builds the island with the twist applied', () => {
    const day = dailyIsland(keyed, '2026-12-03');
    expect(day.config).toEqual(configFor('heavy-drop'));
    expect(day.island.crates.map(crate => crate.gear)).toEqual([3, 4, 8]);
  });

  it('gives each day a stable two-word name with plenty of variety', () => {
    const names = new Set<string>();
    for (let offset = 0; offset < 30; offset++) {
      const id = addDays(FIRST_ISLAND, offset);
      const name = dailyIsland(keyed, id).name;
      expect(name).toMatch(/^[A-Z][a-z]+ [A-Z][a-z]+$/);
      expect(dailyIsland(keyed, id).name).toBe(name);
      names.add(name);
    }
    expect(names.size).toBeGreaterThanOrEqual(20);
  });

  it('gives a different island for the same day under a different secret', () => {
    expect(dailyIsland(keyedWith('other-secret'), '2026-12-01').island).not.toEqual(dailyIsland(keyed, '2026-12-01').island);
  });
});
