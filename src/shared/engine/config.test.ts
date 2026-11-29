import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG, LAST_ROUND, ROUNDS, TWIST_IDS, configFor, type GameConfig } from './config';

describe('DEFAULT_CONFIG', () => {
  it('holds the numbers from the design', () => {
    expect(DEFAULT_CONFIG).toEqual({
      players: 24,
      hearts: 2,
      zone: [99, 3, 2, 1, 0],
      groundGearWeights: [0.3, 0.45, 0.25],
      crates: [[3], [4], [5]],
      crateSpacing: 3,
      fog: false,
    });
  });

  it('has five rounds, the last being round 4', () => {
    expect(ROUNDS).toBe(5);
    expect(LAST_ROUND).toBe(4);
    expect(DEFAULT_CONFIG.zone).toHaveLength(ROUNDS);
  });
});

describe('configFor', () => {
  it('returns the default numbers for no twist', () => {
    expect(configFor('none')).toEqual(DEFAULT_CONFIG);
  });

  it('applies each twist', () => {
    expect(configFor('rich-island').groundGearWeights).toEqual([0.1, 0.5, 0.4]);
    expect(configFor('heavy-drop').crates).toEqual([[3], [4], [8]]);
    expect(configFor('three-hearts').hearts).toBe(3);
    expect(configFor('double-drop').crates).toEqual([[3], [3, 3], [6]]);
    expect(configFor('fog').fog).toBe(true);
  });

  it('lists six twist ids, counting no twist', () => {
    expect(TWIST_IDS).toEqual(['none', 'rich-island', 'heavy-drop', 'three-hearts', 'double-drop', 'fog']);
  });

  it('changes exactly one field per twist', () => {
    const fields = Object.keys(DEFAULT_CONFIG) as (keyof GameConfig)[];
    for (const twist of TWIST_IDS.filter(id => id !== 'none')) {
      const config = configFor(twist);
      const changed = fields.filter(field => JSON.stringify(config[field]) !== JSON.stringify(DEFAULT_CONFIG[field]));
      expect(changed, twist).toHaveLength(1);
    }
  });

  it('never hands out the shared default object', () => {
    for (const twist of TWIST_IDS) expect(configFor(twist)).not.toBe(DEFAULT_CONFIG);
  });

  it('keeps ground gear weights summing to 1', () => {
    for (const twist of TWIST_IDS) {
      const total = configFor(twist).groundGearWeights.reduce((sum, weight) => sum + weight, 0);
      expect(Math.abs(total - 1)).toBeLessThan(1e-9);
    }
  });
});
