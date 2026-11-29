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

  return internal;
}
