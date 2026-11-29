import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createInternalApi } from './routes/internal';

type Config = {
  post: { entrypoints: Record<string, { entry: string }> };
  menu: { items: { endpoint: string; forUserType: string }[] };
  triggers: Record<string, string>;
  scheduler: { tasks: Record<string, { endpoint: string; cron: string }> };
  scripts: Record<string, string>;
  permissions: { redis: boolean; reddit: { enable: boolean; asUser: string[] } };
};

const config = JSON.parse(readFileSync(new URL('../../devvit.json', import.meta.url), 'utf8')) as Config;
const internal = createInternalApi({ runDailyJob: async () => undefined, createPostNow: async () => 't3_x', subredditName: () => 'sub', now: () => 0 });

async function served(endpoint: string): Promise<boolean> {
  expect(endpoint.startsWith('/internal/')).toBe(true);
  const response = await internal.request(endpoint.slice('/internal'.length), { method: 'POST', body: '{}', headers: { 'Content-Type': 'application/json' } });
  return response.status !== 404;
}

describe('devvit.json', () => {
  it('runs the daily job every hour, so a failed run is retried the same day', () => {
    expect(config.scheduler.tasks.daily).toEqual({ endpoint: '/internal/cron/daily', cron: '1 * * * *' });
  });

  it('points every scheduler, menu and trigger entry at a route that exists', async () => {
    const endpoints = [
      ...Object.values(config.scheduler.tasks).map(task => task.endpoint),
      ...config.menu.items.map(item => item.endpoint),
      ...Object.values(config.triggers),
    ];
    expect(endpoints.length).toBeGreaterThanOrEqual(3);
    for (const endpoint of endpoints) expect(await served(endpoint), endpoint).toBe(true);
  });

  it('asks for storage, Reddit, and commenting for the user, and nothing else on their behalf', () => {
    expect(config.permissions).toEqual({ redis: true, reddit: { enable: true, asUser: ['SUBMIT_COMMENT'] } });
  });

  it('offers the post-creating menu action to moderators only', () => {
    expect(config.menu.items.every(item => item.forUserType === 'moderator')).toBe(true);
  });

  it('has a start card and a game entry point, and no script that publishes', () => {
    expect(Object.keys(config.post.entrypoints).sort()).toEqual(['default', 'game']);
    expect(JSON.stringify(config.scripts)).not.toContain('publish');
  });
});
