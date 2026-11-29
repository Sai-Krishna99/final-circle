import { context, reddit } from '@devvit/web/server';
import type { Session } from './game/service';

/** The Devvit glue. Nothing here is unit tested; it is checked on Reddit. */

/** The logged-in visitor, or null. */
export async function currentSession(now: number): Promise<Session | null> {
  const { userId } = context;
  if (!userId) return null;
  const username = await reddit.getCurrentUsername();
  if (!username) return null;
  return { userId, username, now };
}

/** Creates a post in the current subreddit and returns its id. */
export async function submitPost(title: string): Promise<string> {
  const post = await reddit.submitCustomPost({ title });
  return post.id;
}

export function currentPostId(): string | null {
  return context.postId ?? null;
}

export function currentSubredditName(): string {
  return context.subredditName;
}
