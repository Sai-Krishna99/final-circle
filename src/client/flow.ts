import type { ResultsView, RunSnapshot } from '../shared/protocol';
import { ApiFailure } from './api';

/**
 * Runs an action on the player's run. If the server says the screen is out of step with the run
 * (a response was lost, or the same move was sent twice), it reloads the run instead of failing,
 * so the player always has a way forward.
 */
export async function withRecovery(work: () => Promise<RunSnapshot>, reload: () => Promise<RunSnapshot>): Promise<{ snapshot: RunSnapshot; recovered: boolean }> {
  try {
    return { snapshot: await work(), recovered: false };
  } catch (failure) {
    if (failure instanceof ApiFailure && failure.code === 'state') return { snapshot: await reload(), recovered: true };
    throw failure;
  }
}

/** The leaderboard for a finished run. A run still shows its result when this cannot be loaded. */
export async function resultsFor(snapshot: RunSnapshot, load: () => Promise<ResultsView>): Promise<ResultsView | null> {
  if (!snapshot.outcome) return null;
  return load().catch(() => null);
}
