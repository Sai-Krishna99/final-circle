import { beforeEach, describe, expect, it } from 'vitest';
import { FakeRedis } from '../game/fakeRedis';
import { ensureSecret } from '../game/secret';
import { createInternalApi, type InternalDeps } from './internal';

let jobs: number[];
let removed: string[];
let deps: InternalDeps;
beforeEach(() => {
  jobs = [];
  removed = [];
  deps = {
    runDailyJob: async now => {
      jobs.push(now);
    },
    createPostNow: async () => 't3_abc123',
    subredditName: () => 'final_circle_dev',
    now: () => 4242,
    removePost: async postId => {
      removed.push(`post ${postId}`);
    },
    removeComment: async (commentId, postId) => {
      removed.push(`comment ${commentId} on ${postId}`);
    },
  };
});

const post = (app: ReturnType<typeof createInternalApi>, path: string, body: unknown = {}) =>
  app.request(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: typeof body === 'string' ? body : JSON.stringify(body) });

describe('POST /cron/daily', () => {
  it('runs the daily job once', async () => {
    const response = await post(createInternalApi(deps), '/cron/daily');
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: 'ok' });
    expect(jobs).toEqual([4242]);
  });

  it('still answers 200 when the job fails, so the scheduler does not hammer it', async () => {
    const failing = createInternalApi({ ...deps, runDailyJob: async () => { throw new Error('reddit is down'); } });
    const response = await post(failing, '/cron/daily');
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: 'error' });
  });
});

describe('POST /menu/create-post', () => {
  it('sends the moderator to the new post', async () => {
    const response = await post(createInternalApi(deps), '/menu/create-post');
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ navigateTo: 'https://www.reddit.com/r/final_circle_dev/comments/abc123/' });
  });

  it('shows a message when no post was created', async () => {
    for (const createPostNow of [async () => null, async () => { throw new Error('reddit is down'); }]) {
      const response = await post(createInternalApi({ ...deps, createPostNow }), '/menu/create-post');
      expect(await response.json()).toEqual({ showToast: 'The post could not be created. Try again.' });
    }
  });
});

describe('POST /triggers/on-app-install', () => {
  it('runs the daily job so a fresh install has a post', async () => {
    const response = await post(createInternalApi(deps), '/triggers/on-app-install');
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ status: 'success' });
    expect(jobs).toEqual([4242]);
  });

  it('reports an error without failing the install', async () => {
    const failing = createInternalApi({ ...deps, runDailyJob: async () => { throw new Error('reddit is down'); } });
    const response = await post(failing, '/triggers/on-app-install');
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ status: 'error' });
  });
});

describe('delete triggers', () => {
  it('forgets a deleted post', async () => {
    const response = await post(createInternalApi(deps), '/triggers/on-post-delete', { type: 'PostDelete', postId: 't3_gone' });
    expect(await response.json()).toMatchObject({ status: 'success' });
    expect(removed).toEqual(['post t3_gone']);
  });

  it('forgets a deleted comment', async () => {
    const response = await post(createInternalApi(deps), '/triggers/on-comment-delete', { type: 'CommentDelete', commentId: 't1_gone', postId: 't3_post', parentId: 't3_post' });
    expect(await response.json()).toMatchObject({ status: 'success' });
    expect(removed).toEqual(['comment t1_gone on t3_post']);
  });

  it('forgets a deleted comment even when the event does not say which post it was on', async () => {
    await post(createInternalApi(deps), '/triggers/on-comment-delete', { commentId: 't1_gone' });
    expect(removed).toEqual(['comment t1_gone on ']);
  });

  it('does nothing, and says so plainly, when the event names nothing or is not JSON', async () => {
    for (const [path, body] of [['/triggers/on-post-delete', {}], ['/triggers/on-comment-delete', { commentId: 7 }], ['/triggers/on-post-delete', 'not json']] as const) {
      const response = await post(createInternalApi(deps), path, body);
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({ status: 'success' });
    }
    expect(removed).toEqual([]);
  });

  it('reports an error when storage fails, so Reddit can see it', async () => {
    const failing = createInternalApi({ ...deps, removePost: async () => { throw new Error('storage is down'); } });
    const response = await post(failing, '/triggers/on-post-delete', { postId: 't3_gone' });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ status: 'error' });
  });
});

describe('ensureSecret', () => {
  it('creates the secret once and returns the same one afterwards', async () => {
    const redis = new FakeRedis();
    let made = 0;
    const make = () => `${++made}`.padStart(64, 'a');
    const first = await ensureSecret(redis, make);
    expect(first).toHaveLength(64);
    expect(await ensureSecret(redis, make)).toBe(first);
    expect(await ensureSecret(redis, () => 'different')).toBe(first);
  });

  it('settles on one secret when two requests create it at once', async () => {
    const redis = new FakeRedis();
    const [a, b] = await Promise.all([ensureSecret(redis, () => 'first'.padEnd(64, 'x')), ensureSecret(redis, () => 'second'.padEnd(64, 'x'))]);
    expect(a).toBe(b);
  });
});
