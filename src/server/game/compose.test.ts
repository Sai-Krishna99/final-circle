import { describe, expect, it } from 'vitest';
import { createGame } from './compose';
import { FakeRedis } from './fakeRedis';
import type { RedisLike, RedisTx } from './redisStore';
import { ensureSecret } from './secret';
import { DAY1, during } from './serviceTesting';

/** Stands in for Devvit's global `redis`, which talks to whichever installation the current request belongs to. */
function switchingRedis(): { redis: RedisLike; use(target: FakeRedis): void } {
  let current = new FakeRedis();
  const redis: RedisLike = {
    get: key => current.get(key),
    set: (key, value, options) => current.set(key, value, options),
    expire: (key, seconds) => current.expire(key, seconds),
    del: (...keys) => current.del(...keys),
    hGet: (key, field) => current.hGet(key, field),
    hMGet: (key, fields) => current.hMGet(key, fields),
    hGetAll: key => current.hGetAll(key),
    hLen: key => current.hLen(key),
    zRange: (key, start, stop, options) => current.zRange(key, start, stop, options),
    watch: (...keys): Promise<RedisTx> => current.watch(...keys),
  };
  return { redis, use: target => { current = target; } };
}

describe('createGame', () => {
  it('gives each installation its own secret, even through one server instance', async () => {
    const { redis, use } = switchingRedis();
    const installA = new FakeRedis();
    const installB = new FakeRedis();
    const game = createGame(redis, { submit: async () => 't3_post', startThread: async () => 't1_thread', setFlair: async () => undefined, postUrl: postId => postId });

    use(installA);
    const secretA = await game.secret();
    use(installB);
    const secretB = await game.secret();
    use(installA);

    expect(secretA).toMatch(/^[0-9a-f]{64}$/);
    expect(secretB).not.toBe(secretA);
    expect(await game.secret()).toBe(secretA);
  });

  it('plays the same island for an installation on every request', async () => {
    const { redis, use } = switchingRedis();
    const installA = new FakeRedis();
    const installB = new FakeRedis();
    const game = createGame(redis, { submit: async () => 't3_post', startThread: async () => 't1_thread', setFlair: async () => undefined, postUrl: postId => postId });
    const ann = { userId: 't2_ann', username: 'ann', now: during(DAY1) };

    use(installA);
    const first = await (await game.service()).open(ann, DAY1);
    use(installB);
    await (await game.service()).open(ann, DAY1);
    use(installA);
    expect(await (await game.service()).open(ann, DAY1)).toEqual(first);
  });

  it('hands the daily post what it needs', async () => {
    const titles: string[] = [];
    const game = createGame(new FakeRedis(), { submit: async title => { titles.push(title); return 't3_post'; }, startThread: async () => 't1_thread', setFlair: async () => undefined, postUrl: postId => postId });
    const deps = await game.postDeps();
    expect(await deps.submit('hello')).toBe('t3_post');
    expect(titles).toEqual(['hello']);
    expect(deps.store).toBe(game.store);
  });
});

describe('ensureSecret', () => {
  it('does not write again once the secret exists', async () => {
    const redis = new FakeRedis();
    await ensureSecret(redis, () => 'a'.repeat(64));
    let writes = 0;
    const counting: RedisLike = { ...redisMethods(redis), set: (key, value, options) => { writes++; return redis.set(key, value, options); } };
    expect(await ensureSecret(counting, () => 'b'.repeat(64))).toBe('a'.repeat(64));
    expect(writes).toBe(0);
  });
});

function redisMethods(redis: FakeRedis): RedisLike {
  return {
    get: key => redis.get(key),
    set: (key, value, options) => redis.set(key, value, options),
    expire: (key, seconds) => redis.expire(key, seconds),
    del: (...keys) => redis.del(...keys),
    hGet: (key, field) => redis.hGet(key, field),
    hMGet: (key, fields) => redis.hMGet(key, fields),
    hGetAll: key => redis.hGetAll(key),
    hLen: key => redis.hLen(key),
    zRange: (key, start, stop, options) => redis.zRange(key, start, stop, options),
    watch: (...keys) => redis.watch(...keys),
  };
}
