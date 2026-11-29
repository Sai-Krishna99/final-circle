import type { RunSnapshot } from '../shared/protocol';

export type Cue = 'tap' | 'move' | 'gain' | 'hurt' | 'out' | 'finish' | 'win';

/**
 * The sound for a run that has just changed. Null when no new round was played: a first load, a
 * reload, or the screen swapping to a different run. A run that jumps several rounds to its end,
 * because the player went out, still gets exactly one.
 */
export function cueFor(previous: RunSnapshot | null, next: RunSnapshot): Cue | null {
  if (!previous || previous.practice !== next.practice || previous.island.id !== next.island.id) return null;
  if (next.rounds.length <= previous.rounds.length) return null;
  if (next.outcome) {
    if (next.outcome.place === 1) return 'win';
    return next.board.you.standing ? 'finish' : 'out';
  }
  const mine = next.rounds.at(-1)?.roster.find(entry => entry.seat === 0);
  if (mine?.hurt) return 'hurt';
  return mine && mine.gained > 0 ? 'gain' : 'move';
}
