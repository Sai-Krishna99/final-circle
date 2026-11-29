import { describe, expect, it } from 'vitest';
import type { RunOutcome, RunSnapshot } from '../shared/protocol';
import type { RosterEntry, RoundView } from '../shared/view';
import { cueFor } from './cues';
import { runAfter } from './fixtures';

const outcome = (overrides: Partial<RunOutcome> = {}): RunOutcome => ({ place: 5, shared: false, players: 6, gear: 3, hearts: 1, winners: [1], ...overrides });
const mine = (overrides: Partial<RosterEntry> = {}): RosterEntry => ({ seat: 0, gearBefore: 2, gained: 0, hurt: false, out: false, ...overrides });
const round = (index: number, me: RosterEntry | null): RoundView => ({ round: index, cell: me ? 10 : null, prize: 0, roster: me ? [me] : [], crates: [] });
const after = (rounds: RoundView[], overrides: Partial<RunSnapshot> = {}): RunSnapshot => ({ ...runAfter(0), rounds, ...overrides });

describe('cueFor', () => {
  const landed = after([round(0, mine())]);

  it('is silent when a run is first shown, and when nothing new was played', () => {
    expect(cueFor(null, landed)).toBeNull();
    expect(cueFor(landed, landed)).toBeNull();
    expect(cueFor(landed, after([]))).toBeNull();
  });

  it('is silent when the screen swaps to a different run', () => {
    expect(cueFor(after([]), after([round(0, mine())], { practice: true }))).toBeNull();
    const other = after([round(0, mine())]);
    expect(cueFor(after([]), { ...other, island: { ...other.island, id: '2026-12-05' } })).toBeNull();
  });

  it('marks a quiet move, a gain and a lost heart', () => {
    expect(cueFor(after([]), landed)).toBe('move');
    expect(cueFor(landed, after([round(0, mine()), round(1, mine({ gained: 3 }))]))).toBe('gain');
    expect(cueFor(landed, after([round(0, mine()), round(1, mine({ hurt: true }))]))).toBe('hurt');
    expect(cueFor(landed, after([round(0, mine()), round(1, mine({ hurt: true, gained: 2 }))]))).toBe('hurt');
  });

  it('plays one sound for the end of a run, however many rounds went by', () => {
    const rounds = [0, 1, 2, 3, 4].map(index => round(index, mine()));
    const standing = runAfter(0).board;
    expect(cueFor(landed, after(rounds, { outcome: outcome({ place: 1, winners: [0] }) }))).toBe('win');
    expect(cueFor(landed, after(rounds, { outcome: outcome({ place: 4 }) }))).toBe('finish');
    const gone = after([round(0, mine()), round(1, mine({ hurt: true, out: true })), round(2, null), round(3, null), round(4, null)], {
      outcome: outcome({ place: 20, hearts: 0 }),
      board: { ...standing, you: { ...standing.you, standing: false } },
    });
    expect(cueFor(landed, gone)).toBe('out');
  });
});
