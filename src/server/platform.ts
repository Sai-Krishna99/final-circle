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

/** Comments for the visitor. Until Reddit approves the app, Reddit posts it from the app account unless the visitor owns the app. */
export async function submitUserComment(parentId: string, text: string): Promise<{ id: string; url: string }> {
  const comment = await reddit.submitComment({ id: parentId as `t1_${string}` | `t3_${string}`, text, runAs: 'USER' });
  console.log(`Result comment ${comment.id} posted by ${comment.authorName} under ${parentId}: ${comment.url}`);
  return { id: comment.id, url: comment.url };
}

/** Posts the app's stickied results comment on a post and returns its id. */
export async function startThread(postId: string, text: string): Promise<string> {
  const comment = await reddit.submitComment({ id: postId as `t3_${string}`, text });
  // The thread is still the thread if it cannot be pinned, so its id is kept either way.
  await comment.distinguish(true).catch((error: unknown) => console.error('The results thread could not be pinned:', error));
  return comment.id;
}

/** Sets a user's flair in the current subreddit. */
export async function setUserFlair(username: string, text: string): Promise<void> {
  await reddit.setUserFlair({ subredditName: context.subredditName, username, text });
}

export function currentPostId(): string | null {
  return context.postId ?? null;
}

export function currentSubredditName(): string {
  return context.subredditName;
}
