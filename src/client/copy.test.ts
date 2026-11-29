import { describe, expect, it } from 'vitest';
import { newMatch } from '../shared/engine/match';
import { flatIsland, smallConfig } from '../shared/engine/testing';
import type { RunOutcome, SeatName } from '../shared/protocol';
import { boardView, type RosterEntry, type RoundView } from '../shared/view';
import { actionLabel, crateLine, describeRound, ordinal, outcomeLine, roundLabel } from './copy';

const seats: SeatName[] = [
  { name: 'you', house: false },
  { name: 'ann', house: false },
  { name: 'House Heron', house: true },
  { name: 'bob', house: false },
];

const entry = (seat: number, gearBefore: number, overrides: Partial<RosterEntry> = {}): RosterEntry => ({ seat, gearBefore, gained: 0, hurt: false, out: false, ...overrides });
const view = (roster: RosterEntry[], overrides: Partial<RoundView> = {}): RoundView => ({ round: 1, cell: 17, prize: 0, roster, crates: [], ...overrides });
const outcome = (overrides: Partial<RunOutcome>): RunOutcome => ({ place: 5, shared: false, players: 24, gear: 3, hearts: 1, winners: [1], ...overrides });

describe('labels', () => {
  it('names the rounds', () => {
    expect([0, 1, 2, 3, 4].map(roundLabel)).toEqual(['Landing', 'Move 1', 'Move 2', 'Move 3', 'Last square']);
  });

  it('writes ordinals', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 101, 111].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '23rd', '101st', '111th']);
  });

  it('labels the action button for each situation', () => {
    const fresh = newMatch(flatIsland(), smallConfig(2));
    const landing = boardView(fresh, 0);
    expect(actionLabel(landing, null)).toBe('Tap a square to land');
    expect(actionLabel(landing, 17)).toBe('Land on D3');
    const moving = boardView({ ...fresh, round: 2, position: [17, 30] }, 0);
    expect(actionLabel(moving, null)).toBe('Tap a square to move');
    expect(actionLabel(moving, 17)).toBe('Stay on D3');
    expect(actionLabel(moving, 24)).toBe('Move to D4');
    const last = boardView({ ...fresh, round: 4, position: [17, 30] }, 0);
    expect(actionLabel(last, null)).toBe('Go to the last square');
    expect(actionLabel(last, 24)).toBe('Go to the last square');
  });
});

describe('describeRound', () => {
  it('describes being alone', () => {
    expect(describeRound(view([entry(0, 0, { gained: 2 })], { prize: 2 }), seats)).toEqual({ tone: 'good', text: 'D3: nobody else here. You pick up 2 gear.' });
    expect(describeRound(view([entry(0, 1)]), seats)).toEqual({ tone: 'plain', text: 'D3: nobody else here, and nothing to pick up.' });
  });

  it('describes being the strongest', () => {
    expect(describeRound(view([entry(0, 5, { gained: 3 }), entry(1, 2, { hurt: true })], { prize: 3 }), seats)).toEqual({ tone: 'good', text: 'D3: you had the most gear (5 vs 2). You take the 3 gear.' });
    expect(describeRound(view([entry(0, 5), entry(1, 2, { hurt: true })]), seats)).toEqual({ tone: 'good', text: 'D3: you had the most gear (5 vs 2). Nothing to take here.' });
  });

  it('describes a tie for strongest', () => {
    expect(describeRound(view([entry(0, 1, { gained: 1 }), entry(1, 1, { gained: 1 }), entry(3, 1, { gained: 1 })], { prize: 2 }), seats)).toEqual({ tone: 'good', text: 'D3: tied on 1 gear with 2 others. You split the gear: +1 each.' });
    expect(describeRound(view([entry(0, 0), entry(1, 0)]), seats)).toEqual({ tone: 'plain', text: 'D3: tied on 0 gear with 1 other. Nothing to split, and nobody is hurt.' });
  });

  it('describes being beaten', () => {
    expect(describeRound(view([entry(1, 5, { gained: 1 }), entry(0, 2, { hurt: true })], { prize: 1 }), seats)).toEqual({ tone: 'bad', text: 'D3: ann had 5 gear to your 2. You lose a heart.' });
    expect(describeRound(view([entry(1, 5), entry(0, 2, { hurt: true, out: true })]), seats)).toEqual({ tone: 'bad', text: 'D3: ann had 5 gear to your 2. You lose a heart. You are out.' });
    expect(describeRound(view([entry(1, 5), entry(3, 5), entry(0, 2, { hurt: true })]), seats)).toEqual({ tone: 'bad', text: 'D3: 2 players had 5 gear to your 2. You lose a heart.' });
  });

  it('names a house player as it is labelled', () => {
    expect(describeRound(view([entry(2, 4), entry(0, 1, { hurt: true })]), seats)?.text).toBe('D3: House Heron had 4 gear to your 1. You lose a heart.');
  });

  it('speaks of the last square by name', () => {
    expect(describeRound(view([entry(0, 9), entry(1, 4, { hurt: true })], { round: 4, cell: 24 }), seats)).toEqual({ tone: 'good', text: 'The last square: you had the most gear (9 vs 4). You win the match.' });
    expect(describeRound(view([entry(0, 4), entry(1, 4)], { round: 4, cell: 24 }), seats)).toEqual({ tone: 'plain', text: 'The last square: tied on 4 gear with 1 other. Hearts decide who is ahead.' });
    expect(describeRound(view([entry(1, 9), entry(0, 4, { hurt: true })], { round: 4, cell: 24 }), seats)?.text).toBe('The last square: ann had 9 gear to your 4. You lose a heart.');
  });

  it('says nothing for a player who was already out', () => {
    expect(describeRound(view([], { cell: null }), seats)).toBeNull();
  });
});

describe('crateLine', () => {
  const crate = (takers: number[], contenders: number) => view([entry(0, 0)], { crates: [{ cell: 31, gear: 4, takers, contenders }] });

  it('says who took the crate', () => {
    expect(crateLine(crate([1], 2), seats)).toBe('Crate: ann took it at D5.');
    expect(crateLine(crate([1, 3, 2], 3), seats)).toBe('Crate: 3 players split it at D5.');
    expect(crateLine(crate([], 0), seats)).toBe('Crate: nobody reached D5. It is still there.');
  });

  it('says nothing when the player took it, shared in it, or no crate landed', () => {
    expect(crateLine(crate([0], 1), seats)).toBeNull();
    expect(crateLine(crate([0, 1], 2), seats)).toBeNull();
    expect(crateLine(view([entry(0, 0)]), seats)).toBeNull();
  });

  it('reports two crates landing in one round', () => {
    const both = view([entry(0, 0)], { crates: [{ cell: 31, gear: 4, takers: [1], contenders: 1 }, { cell: 10, gear: 4, takers: [], contenders: 0 }] });
    expect(crateLine(both, seats)).toBe('Crate: ann took it at D5. Crate: nobody reached D2. It is still there.');
  });
});

describe('outcomeLine', () => {
  it('reports a win, a shared win and a placing', () => {
    expect(outcomeLine(outcome({ place: 1, gear: 9, winners: [0] }), seats)).toBe('You won with 9 gear.');
    expect(outcomeLine(outcome({ place: 1, shared: true, gear: 9, winners: [0, 1] }), seats)).toBe('Joint 1st with ann on 9 gear.');
    expect(outcomeLine(outcome({ place: 1, shared: true, gear: 0, winners: [0, 1, 2, 3] }), seats)).toBe('Joint 1st with ann and 2 others on 0 gear.');
    expect(outcomeLine(outcome({ place: 5, gear: 3, winners: [1] }), seats)).toBe('5th of 24 with 3 gear. ann won.');
    expect(outcomeLine(outcome({ place: 3, shared: true, gear: 3, winners: [1, 3] }), seats)).toBe('Joint 3rd of 24 with 3 gear. ann and 1 other shared the win.');
  });
});
