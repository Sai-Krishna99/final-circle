import { describe, expect, it } from 'vitest';
import * as engine from './index';
import { DEFAULT_CONFIG, TWIST_IDS, configFor } from './config';
import { makeIsland } from './island';
import { makeRng } from './rng';
import { playHouseMatch, simulate } from './sim';

describe('playHouseMatch', () => {
  it('returns the state after each of the five rounds', () => {
    const states = playHouseMatch(makeIsland(5, 6, DEFAULT_CONFIG), DEFAULT_CONFIG, makeRng(5));
    expect(states.map(state => state.round)).toEqual([1, 2, 3, 4, 5]);
    expect(states[0]!.position.every(cell => cell >= 0)).toBe(true);
  });
});

describe('simulate', () => {
  const seeds = [401, 402, 403, 404, 405, 406];

  it('plays like the tested prototype with the default numbers', () => {
    const report = simulate(seeds, 50, DEFAULT_CONFIG);
    expect(report.matches).toBe(300);
    expect(report.standingPerRound).toHaveLength(5);
    expect(report.standingPerRound[0]).toBe(24);
    expect(report.standingPerRound[4]).toBeGreaterThan(7);
    expect(report.standingPerRound[4]).toBeLessThan(17);
    expect(report.zeroGearShare).toBeLessThan(0.1);
    expect(report.leaderAfterMove2Wins).toBeGreaterThan(0.3);
    expect(report.leaderAfterMove2Wins).toBeLessThan(0.65);
    expect(report.meanWinnerGear).toBeGreaterThan(4);
  });

  it('gives the same report for the same seeds', () => {
    expect(simulate([401], 20, DEFAULT_CONFIG)).toEqual(simulate([401], 20, DEFAULT_CONFIG));
  });

  it('completes matches under every twist', () => {
    for (const twist of TWIST_IDS) expect(simulate([501, 502], 10, configFor(twist)).matches, twist).toBe(20);
  });

  it('keeps double drop as open as a standard island after Move 2', () => {
    const many = Array.from({ length: 100 }, (_, index) => 1000 + index * 13);
    const standard = simulate(many, 20, DEFAULT_CONFIG).leaderAfterMove2Wins;
    const doubleDrop = simulate(many, 20, configFor('double-drop')).leaderAfterMove2Wins;
    expect(Math.abs(doubleDrop - standard)).toBeLessThan(0.06);
  });

  it('leaves more players standing at the end with three hearts', () => {
    const standard = simulate(seeds, 20, DEFAULT_CONFIG).standingPerRound[4]!;
    const threeHearts = simulate(seeds, 20, configFor('three-hearts')).standingPerRound[4]!;
    expect(threeHearts).toBeGreaterThan(standard);
  });
});

describe('index', () => {
  it('exports the public functions', () => {
    for (const name of ['makeIsland', 'newMatch', 'legalMoves', 'resolveRound', 'standings', 'houseChoice', 'makePersona', 'configFor', 'simulate', 'makeRng', 'seedFromText', 'cellLabel'] as const) {
      expect(typeof engine[name], name).toBe('function');
    }
  });

  it('does not export the test helpers', () => {
    expect('flatIsland' in engine).toBe(false);
  });
});
