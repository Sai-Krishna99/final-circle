import { Hono } from 'hono';
import type { TriggerResponse, UiResponse } from '@devvit/web/shared';
import { postUrl } from '../game/posts';

/** What the scheduler, menu and trigger routes need, so they can be tested without the platform. */
export interface InternalDeps {
  runDailyJob(now: number): Promise<void>;
  /** Creates a post for today's island straight away. Returns its id, or null if none was created. */
  createPostNow(now: number): Promise<string | null>;
  subredditName(): string;
  now(): number;
  /** Forgets everything stored about a post Reddit says was deleted. */
  removePost(postId: string): Promise<void>;
  /** Forgets a comment Reddit says was deleted. */
  removeComment(commentId: string, postId: string): Promise<void>;
}

/** The ids a delete event carries. Anything that is not a non-empty string is treated as absent. */
async function idsFrom(request: { json(): Promise<unknown> }): Promise<{ postId: string | null; commentId: string | null }> {
  const body: unknown = await request.json().catch(() => null);
  const record = typeof body === 'object' && body !== null ? (body as Record<string, unknown>) : {};
  const id = (value: unknown): string | null => (typeof value === 'string' && value.length > 0 ? value : null);
  return { postId: id(record.postId), commentId: id(record.commentId) };
}

/** Routes Reddit itself calls. Mount at `/internal`. */
export function createInternalApi(deps: InternalDeps): Hono {
  const internal = new Hono();

  // Always answers 200. The job is scheduled hourly and is safe to repeat, so a failed run is retried within the hour.
  internal.post('/cron/daily', async c => {
    try {
      await deps.runDailyJob(deps.now());
      return c.json({ status: 'ok' });
    } catch (error) {
      console.error('Daily job failed:', error);
      return c.json({ status: 'error' });
    }
  });

  internal.post('/menu/create-post', async c => {
    try {
      const postId = await deps.createPostNow(deps.now());
      if (postId) return c.json<UiResponse>({ navigateTo: postUrl(deps.subredditName(), postId) });
    } catch (error) {
      console.error('Creating a post from the menu failed:', error);
    }
    return c.json<UiResponse>({ showToast: 'The post could not be created. Try again.' });
  });

  internal.post('/triggers/on-app-install', async c => {
    try {
      await deps.runDailyJob(deps.now());
      return c.json<TriggerResponse>({ status: 'success', message: 'Today\'s island is posted.' });
    } catch (error) {
      console.error('Install trigger failed:', error);
      return c.json<TriggerResponse>({ status: 'error', message: 'Today\'s island could not be posted.' });
    }
  });

  // Reddit's rules: what the game stored about a deleted post or comment must be deleted too.
  internal.post('/triggers/on-post-delete', async c => {
    try {
      const { postId } = await idsFrom(c.req);
      if (postId) await deps.removePost(postId);
      return c.json<TriggerResponse>({ status: 'success' });
    } catch (error) {
      console.error('Forgetting a deleted post failed:', error);
      return c.json<TriggerResponse>({ status: 'error', message: 'The deleted post could not be forgotten.' });
    }
  });

  internal.post('/triggers/on-comment-delete', async c => {
    try {
      const { postId, commentId } = await idsFrom(c.req);
      // A result comment is found by its own id; the post only matters for a results thread.
      if (commentId) await deps.removeComment(commentId, postId ?? '');
      return c.json<TriggerResponse>({ status: 'success' });
    } catch (error) {
      console.error('Forgetting a deleted comment failed:', error);
      return c.json<TriggerResponse>({ status: 'error', message: 'The deleted comment could not be forgotten.' });
    }
  });

  return internal;
}
