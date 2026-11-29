import { describe, expect, it } from 'vitest';
import { TWIST_IDS } from './engine/config';
import { TWIST_INFO } from './twists';

describe('TWIST_INFO', () => {
  it('describes every twist with a short label and a one-sentence blurb', () => {
    for (const twist of TWIST_IDS) {
      const info = TWIST_INFO[twist];
      expect(info, twist).toBeDefined();
      expect(info.label.split(' ').length, twist).toBeGreaterThanOrEqual(2);
      expect(info.label.split(' ').length, twist).toBeLessThanOrEqual(3);
      expect(info.blurb.length, twist).toBeLessThan(90);
      expect(info.blurb.endsWith('.'), twist).toBe(true);
      expect(info.blurb.slice(0, -1).includes('.'), twist).toBe(false);
    }
  });

  it('calls a day with no twist a standard island', () => {
    expect(TWIST_INFO.none).toEqual({ label: 'Standard island', blurb: 'No twist on this island.' });
  });
});
