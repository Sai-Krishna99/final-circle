import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG, ROUNDS } from './config';
import { PERSONAS, houseChoice, makePersona, type PersonaKind } from './house';
import { makeIsland } from './island';
import { isStanding, legalMoves, newMatch, resolveRound, type MatchState } from './match';
import { makeRng } from './rng';
import { flatIsland, smallConfig } from './testing';

describe('personas', () => {
  it('has the four temperaments from the prototype', () => {
    expect(PERSONAS).toEqual({
      bold: { kind: 'bold', greed: 1.6, caution: 0.5, temperature: 0.5 },
      careful: { kind: 'careful', greed: 0.8, caution: 2.2, temperature: 0.4 },
      steady: { kind: 'steady', greed: 1.1, caution: 1.2, temperature: 0.6 },
      loose: { kind: 'loose', greed: 0.6, caution: 0.6, temperature: 2.5 },
    });
  });

  it('draws them 20% bold, 25% careful, 40% steady, 15% loose', () => {
    const rng = makeRng(1);
    const counts: Record<PersonaKind, number> = { bold: 0, careful: 0, steady: 0, loose: 0 };
    for (let i = 0; i < 2000; i++) counts[makePersona(rng).kind]++;
    expect(counts.bold / 2000).toBeGreaterThan(0.15);
    expect(counts.bold / 2000).toBeLessThan(0.25);
    expect(counts.careful / 2000).toBeGreaterThan(0.2);
    expect(counts.careful / 2000).toBeLessThan(0.3);
    expect(counts.steady / 2000).toBeGreaterThan(0.35);
    expect(counts.steady / 2000).toBeLessThan(0.45);
    expect(counts.loose / 2000).toBeGreaterThan(0.1);
    expect(counts.loose / 2000).toBeLessThan(0.2);
  });
});

describe('houseChoice', () => {
  it('only ever chooses legal squares, through 50 full matches', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const rng = makeRng(seed * 13);
      const personas = Array.from({ length: DEFAULT_CONFIG.players }, () => makePersona(rng));
      let state = newMatch(makeIsland(seed, seed + 5000, DEFAULT_CONFIG), DEFAULT_CONFIG);
      while (state.round < ROUNDS) {
        const current = state;
        const choices = personas.map((persona, player) => {
          if (!isStanding(current, player)) return null;
          const choice = houseChoice(current, player, persona, rng);
          expect(legalMoves(current, player)).toContain(choice);
          return choice;
        });
        state = resolveRound(current, choices).state;
      }
      expect(state.round).toBe(ROUNDS);
    }
  });

  it('makes the same choice from the same state, persona and seed', () => {
    const state = newMatch(makeIsland(3, 4, DEFAULT_CONFIG), DEFAULT_CONFIG);
    expect(houseChoice(state, 0, PERSONAS.steady, makeRng(9))).toBe(houseChoice(state, 0, PERSONAS.steady, makeRng(9)));
  });

  it('goes to the last square in the last round', () => {
    const state: MatchState = { ...newMatch(flatIsland(), smallConfig(1)), round: 4, position: [16] };
    expect(houseChoice(state, 0, PERSONAS.loose, makeRng(2))).toBe(24);
  });

  it('refuses to choose for a player who is out', () => {
    const state: MatchState = { ...newMatch(flatIsland(), smallConfig(2)), round: 2, position: [16, 17], outRound: [1, -1] };
    expect(() => houseChoice(state, 0, PERSONAS.steady, makeRng(2))).toThrow('no legal move');
  });

  it('takes a crate nobody else can reach', () => {
    const island = flatIsland({}, [{ round: 1, cell: 17, gear: 3 }]);
    const state: MatchState = { ...newMatch(island, smallConfig(1)), round: 1, position: [16] };
    const rng = makeRng(4);
    let tookCrate = 0;
    for (let i = 0; i < 100; i++) if (houseChoice(state, 0, PERSONAS.steady, rng) === 17) tookCrate++;
    expect(tookCrate).toBeGreaterThanOrEqual(90);
  });

  it('keeps a careful player on one heart away from a stronger opponent', () => {
    const state: MatchState = {
      ...newMatch(flatIsland({ 9: 2, 25: 1 }), smallConfig(2)),
      round: 2,
      position: [17, 9],
      gear: [0, 5],
      hearts: [1, 2],
    };
    const rng = makeRng(6);
    let walkedIn = 0;
    for (let i = 0; i < 100; i++) if (houseChoice(state, 0, PERSONAS.careful, rng) === 9) walkedIn++;
    expect(walkedIn).toBeLessThanOrEqual(5);
  });
});
