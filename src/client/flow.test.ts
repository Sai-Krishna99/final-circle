import { describe, expect, it } from 'vitest';
import type { ResultsView, RunSnapshot } from '../shared/protocol';
import { ApiFailure } from './api';
import { postOnce, resultsFor, withRecovery } from './flow';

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

describe('resultsFor', () => {
  const finished = { outcome: { place: 1 } } as RunSnapshot;
  const unfinished = { outcome: null } as RunSnapshot;
  const loaded = { played: 3 } as ResultsView;

  it('loads the leaderboard for a finished run', async () => {
    expect(await resultsFor(finished, async () => loaded)).toBe(loaded);
  });

  it('does not ask for a leaderboard while the run is still going', async () => {
    let asked = 0;
    expect(await resultsFor(unfinished, async () => { asked++; return loaded; })).toBeNull();
    expect(asked).toBe(0);
  });

  it('still lets the result show when the leaderboard cannot be loaded', async () => {
    expect(await resultsFor(finished, async () => { throw new TypeError('Failed to fetch'); })).toBeNull();
  });
});

describe('postOnce', () => {
  const refused = async (): Promise<{ url: string }> => {
    throw new ApiFailure('state', 'You have already posted this result.');
  };
  const stored = (commented: boolean, commentUrl: string | null) => async () => ({ commented, commentUrl });

  it('gives the new comment\'s address, without asking again', async () => {
    let checks = 0;
    const url = await postOnce(async () => ({ url: 'https://reddit.test/c1' }), async () => { checks++; return { commented: true, commentUrl: null }; });
    expect(url).toBe('https://reddit.test/c1');
    expect(checks).toBe(0);
  });

  it('treats a refusal as posted only when the server confirms the comment exists', async () => {
    expect(await postOnce(refused, stored(true, 'https://reddit.test/c1'))).toBe('https://reddit.test/c1');
    expect(await postOnce(refused, stored(true, null))).toBeNull();
    await expect(postOnce(refused, stored(false, null))).rejects.toThrow('You have already posted this result.');
  });

  it('passes on any other failure, so the player can try again', async () => {
    await expect(postOnce(async () => { throw new ApiFailure('server', 'Something went wrong. Try again.'); }, stored(true, null))).rejects.toThrow('Something went wrong. Try again.');
    await expect(postOnce(async () => { throw new Error('offline'); }, stored(true, null))).rejects.toThrow('offline');
  });
});
