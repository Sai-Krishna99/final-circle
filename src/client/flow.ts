import type { RunSnapshot } from '../shared/protocol';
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
