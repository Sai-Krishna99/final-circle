import type { IslandSummary } from '../../shared/protocol';
import { TWIST_INFO } from '../../shared/twists';
import { ordinal } from '../../shared/words';

/** The stickied comment on each island's post. Results are posted as replies to it. */
export const THREAD_TEXT = 'Results thread. Finish your run, then use "Post result as comment" on the result screen to add yours as a reply.';

export interface ResultEntry {
  username: string;
  island: Pick<IslandSummary, 'number' | 'name' | 'twist'>;
  place: number;
  shared: boolean;
  players: number;
  gear: number;
  hearts: number;
  streak: number;
}

/**
 * A finished run as one comment. It names the player, so it reads correctly whether Reddit posts it
 * from the player's account or the app's, and it never names a square, so it spoils nothing.
 */
export function resultComment(entry: ResultEntry): string {
  const { island } = entry;
  // Underscores would pair up as italics inside the bold name.
  const name = `**${entry.username.replace(/_/g, '\\_')}**`;
  const where = `Island ${island.number}, ${island.name}${island.twist === 'none' ? '' : ` (${TWIST_INFO[island.twist].label})`}`;
  const hearts = entry.hearts === 0 ? 'no hearts left' : `${entry.hearts} heart${entry.hearts === 1 ? '' : 's'} left`;
  const streak = entry.streak >= 2 ? ` Streak: ${entry.streak} days.` : '';
  if (entry.place === 1 && !entry.shared) return `${name} won ${where} with ${entry.gear} gear and ${hearts}.${streak}`;
  const finish = entry.place === 1 ? 'shared 1st' : `finished ${entry.shared ? 'joint ' : ''}${ordinal(entry.place)}`;
  return `${name} ${finish} of ${entry.players} on ${where}: ${entry.gear} gear, ${hearts}.${streak}`;
}
