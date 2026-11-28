import { describe, expect, it } from 'vitest';
import { makeRng, pick, seedFromText } from './rng';

describe('makeRng', () => {
  it('repeats the same sequence for the same seed', () => {
    const a = makeRng(42);
    const b = makeRng(42);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });

  it('differs between seeds', () => {
    expect(makeRng(1)()).not.toBe(makeRng(2)());
  });

  it('stays at or above 0 and below 1', () => {
    const rng = makeRng(7);
    for (let i = 0; i < 1000; i++) {
      const value = rng();
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });
});

describe('seedFromText', () => {
  it('matches the 32-bit FNV-1a reference values', () => {
    expect(seedFromText('')).toBe(2166136261);
    expect(seedFromText('a')).toBe(3826002220);
  });

  it('gives different seeds for different days', () => {
    expect(seedFromText('2026-12-01')).not.toBe(seedFromText('2026-12-02'));
  });
});

describe('pick', () => {
  it('returns the only item of a one-item list', () => {
    expect(pick(makeRng(3), ['x'])).toBe('x');
  });

  it('always returns an item from the list', () => {
    const rng = makeRng(5);
    const items = ['a', 'b', 'c', 'd', 'e'];
    for (let i = 0; i < 100; i++) expect(items).toContain(pick(rng, items));
  });
});
