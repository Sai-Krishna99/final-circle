import { describe, expect, it } from 'vitest';
import { THREAD_TEXT, resultComment, type ResultEntry } from './comment';

const entry = (overrides: Partial<ResultEntry> = {}): ResultEntry => ({
  username: 'ann',
  island: { number: 5, name: 'Salt Marsh', twist: 'fog' },
  place: 3,
  shared: false,
  players: 24,
  gear: 9,
  hearts: 1,
  streak: 1,
  ...overrides,
});

describe('resultComment', () => {
  it('reports a finish in the third person, so it reads right from either account', () => {
    expect(resultComment(entry())).toBe('**ann** finished 3rd of 24 on Island 5, Salt Marsh (Fog bank): 9 gear, 1 heart left.');
    expect(resultComment(entry({ shared: true, place: 18, gear: 0, hearts: 0 }))).toBe('**ann** finished joint 18th of 24 on Island 5, Salt Marsh (Fog bank): 0 gear, no hearts left.');
  });

  it('reports a win and a shared win', () => {
    expect(resultComment(entry({ place: 1, gear: 11, hearts: 2 }))).toBe('**ann** won Island 5, Salt Marsh (Fog bank) with 11 gear and 2 hearts left.');
    expect(resultComment(entry({ place: 1, shared: true, gear: 11, hearts: 2 }))).toBe('**ann** shared 1st of 24 on Island 5, Salt Marsh (Fog bank): 11 gear, 2 hearts left.');
  });

  it('leaves the twist out on a standard island', () => {
    expect(resultComment(entry({ island: { number: 7, name: 'Gull Reach', twist: 'none' } }))).toBe('**ann** finished 3rd of 24 on Island 7, Gull Reach: 9 gear, 1 heart left.');
  });

  it('adds a streak of two days or more', () => {
    expect(resultComment(entry({ streak: 4 }))).toBe('**ann** finished 3rd of 24 on Island 5, Salt Marsh (Fog bank): 9 gear, 1 heart left. Streak: 4 days.');
    expect(resultComment(entry({ streak: 0 }))).not.toContain('Streak');
  });

  it('keeps underscores in a username from turning into markdown', () => {
    expect(resultComment(entry({ username: '_salt_marsh_' }))).toContain('**\\_salt\\_marsh\\_** finished 3rd');
  });

  it('never names a square', () => {
    for (const text of [resultComment(entry()), resultComment(entry({ place: 1 })), THREAD_TEXT]) expect(text).not.toMatch(/\b[A-G][1-7]\b/);
  });
});
