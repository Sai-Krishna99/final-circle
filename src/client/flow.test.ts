import { describe, expect, it } from 'vitest';
import type { RunSnapshot } from '../shared/protocol';
import { ApiFailure } from './api';
import { withRecovery } from './flow';

const snapshot = (round: number): RunSnapshot => ({ board: { round } } as RunSnapshot);

describe('withRecovery', () => {
  it('returns the result of an action that worked', async () => {
    let reloads = 0;
    const result = await withRecovery(async () => snapshot(2), async () => { reloads++; return snapshot(9); });
    expect(result).toEqual({ snapshot: snapshot(2), recovered: false });
    expect(reloads).toBe(0);
  });

  it('reloads the run when the server says the screen is out of step', async () => {
    const result = await withRecovery(
      async () => { throw new ApiFailure('state', 'This run is waiting on round 2, not 1.'); },
      async () => snapshot(2),
    );
    expect(result).toEqual({ snapshot: snapshot(2), recovered: true });
  });

  it('passes on any other failure without reloading', async () => {
    let reloads = 0;
    const reload = async () => { reloads++; return snapshot(0); };
    await expect(withRecovery(async () => { throw new ApiFailure('illegal', 'You cannot move to that square.'); }, reload)).rejects.toThrow('You cannot move to that square.');
    await expect(withRecovery(async () => { throw new TypeError('Failed to fetch'); }, reload)).rejects.toThrow('Failed to fetch');
    expect(reloads).toBe(0);
  });

  it('passes on a failure of the reload itself', async () => {
    await expect(
      withRecovery(async () => { throw new ApiFailure('state', 'out of step'); }, async () => { throw new ApiFailure('server', 'Something went wrong. Try again.'); }),
    ).rejects.toThrow('Something went wrong. Try again.');
  });
});
