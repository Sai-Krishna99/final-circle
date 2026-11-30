import { beforeEach, describe, expect, it } from 'vitest';
import { FakeRedis } from './fakeRedis';
import { RedisStore } from './redisStore';
import { GameService } from './service';
import { greedy, playOut } from './serviceTesting';
import { describeStore } from './storeContract';
import type { RouteRecord, RunRecord } from './store';

const ISLAND = '2026-12-01';

function route(userId: string, overrides: Partial<RouteRecord> = {}): RouteRecord {
  return { userId, username: userId.slice(3), route: [16, 17, 17, 24, 24], place: 5, shared: false, gear: 3, hearts: 2, finishedAt: 1000, late: false, ...overrides };
}

function run(overrides: Partial<RunRecord> = {}): RunRecord {
  return { islandId: ISLAND, userId: 't2_ann', username: 'ann', practice: false, seats: [{ kind: 'you' }], choices: [], finished: false, startedAt: 1000, finishedAt: null, outcome: null, ...overrides };
}

describeStore('RedisStore', () => new RedisStore(new FakeRedis()));

describe('FakeRedis behaves as measured on Reddit', () => {
  it('sets a key only if it is absent, reporting OK or an empty string', async () => {
    const redis = new FakeRedis();
    expect(await redis.set('k', '1', { nx: true })).toBe('OK');
    expect(await redis.set('k', '2', { nx: true })).toBe('');
    expect(await redis.get('k')).toBe('1');
    expect(await redis.set('k', '3')).toBe('OK');
    expect(await redis.get('k')).toBe('3');
  });

  it('returns undefined or empty for what is missing', async () => {
    const redis = new FakeRedis();
    expect(await redis.get('nope')).toBeUndefined();
    expect(await redis.hGet('nope', 'f')).toBeUndefined();
    expect(await redis.hGetAll('nope')).toEqual({});
    expect(await redis.hLen('nope')).toBe(0);
    expect(await redis.hMGet('nope', ['a', 'b'])).toEqual([null, null]);
    expect(await redis.zRange('nope', 0, -1, { by: 'rank' })).toEqual([]);
  });

  it('orders a sorted set by score, then by member, and can reverse', async () => {
    const redis = new FakeRedis();
    const tx = await redis.watch();
    await tx.multi();
    await tx.zAdd('z', { member: '0002:b', score: 5 }, { member: '0001:a', score: 5 }, { member: '0003:c', score: 1 });
    await tx.exec();
    expect((await redis.zRange('z', 0, -1, { by: 'rank' })).map(entry => entry.member)).toEqual(['0003:c', '0001:a', '0002:b']);
    expect((await redis.zRange('z', 0, 1, { by: 'rank', reverse: true })).map(entry => entry.member)).toEqual(['0002:b', '0001:a']);
  });

  it('runs a transaction and returns one reply per command', async () => {
    const redis = new FakeRedis();
    const tx = await redis.watch('t');
    await tx.multi();
    await tx.set('t', 'first');
    await tx.hSet('h', { a: '1' });
    expect(await tx.exec()).toHaveLength(2);
    expect(await redis.get('t')).toBe('first');
    expect(await redis.hGet('h', 'a')).toBe('1');
  });

  it('fails a transaction, writing nothing, when a watched key changed', async () => {
    const redis = new FakeRedis();
    const tx = await redis.watch('t');
    await redis.set('t', 'changed-outside');
    await tx.multi();
    await tx.set('t', 'from-transaction');
    await tx.hSet('h', { a: '1' });
    await expect(tx.exec()).rejects.toThrow(/transaction failed/);
    expect(await redis.get('t')).toBe('changed-outside');
    expect(await redis.hGet('h', 'a')).toBeUndefined();
  });

  it('deletes keys of any kind', async () => {
    const redis = new FakeRedis();
    await redis.set('k', '1');
    await redis.del('k', 'missing');
    expect(await redis.get('k')).toBeUndefined();
  });
});

describe('RedisStore under contention', () => {
  it('records both routes when two players finish at the same moment', async () => {
    const store = new RedisStore(new FakeRedis());
    const added = await Promise.all([store.addRoute(ISLAND, route('t2_ann', { route: [16] })), store.addRoute(ISLAND, route('t2_bob', { route: [16] }))]);
    expect(added).toEqual([true, true]);
    expect(await store.routeCount(ISLAND)).toBe(2);
    expect((await store.leaderboard(ISLAND, 10)).map(entry => entry.userId).sort()).toEqual(['t2_ann', 't2_bob']);
    expect((await store.landings(ISLAND))[16]).toBe(2);
  });

  it('records every route when twenty players finish at once', async () => {
    const store = new RedisStore(new FakeRedis());
    const users = Array.from({ length: 20 }, (_, n) => `t2_user${n}`);
    const added = await Promise.all(users.map((userId, n) => store.addRoute(ISLAND, route(userId, { finishedAt: 1000 + n }))));
    expect(added.every(Boolean)).toBe(true);
    expect(await store.routeCount(ISLAND)).toBe(20);
    expect(await store.leaderboard(ISLAND, 50)).toHaveLength(20);
    expect(await store.recentRoutes(ISLAND, 50)).toHaveLength(20);
  });

  it('records one route when the same player finishes twice at once', async () => {
    const store = new RedisStore(new FakeRedis());
    const added = await Promise.all([store.addRoute(ISLAND, route('t2_ann', { gear: 1 })), store.addRoute(ISLAND, route('t2_ann', { gear: 9 }))]);
    expect(added.filter(Boolean)).toHaveLength(1);
    expect(await store.routeCount(ISLAND)).toBe(1);
    expect(await store.leaderboard(ISLAND, 10)).toHaveLength(1);
    expect((await store.landings(ISLAND)).reduce((total, count) => total + count, 0)).toBe(1);
  });

  it('accepts exactly one of two saves for the same round at once', async () => {
    const store = new RedisStore(new FakeRedis());
    await store.createRun(run());
    const saved = await Promise.all([store.saveRun(run({ choices: [16] }), 0), store.saveRun(run({ choices: [30] }), 0)]);
    expect(saved.filter(Boolean)).toHaveLength(1);
    expect((await store.getRun(ISLAND, 't2_ann', false))?.choices).toHaveLength(1);
  });

  it('creates one run when two are created at once', async () => {
    const store = new RedisStore(new FakeRedis());
    const created = await Promise.all([store.createRun(run({ startedAt: 1 })), store.createRun(run({ startedAt: 2 }))]);
    expect(created.filter(Boolean)).toHaveLength(1);
  });

  it('claims the daily post once when two claims arrive at once', async () => {
    const store = new RedisStore(new FakeRedis());
    const claims = await Promise.all([store.claimDailyPost(ISLAND), store.claimDailyPost(ISLAND)]);
    expect(claims.filter(Boolean)).toHaveLength(1);
  });
});

describe('a missing key reported as null', () => {
  it('still reads as not commented', async () => {
    const redis = new FakeRedis();
    const nulls = Object.assign(Object.create(redis) as FakeRedis, { get: async () => null as unknown as undefined });
    expect(await new RedisStore(nulls).hasCommented(ISLAND, 't2_ann')).toBe(false);
  });
});

describe('retention of player data', () => {
  const DAY = 86_400_000;
  const stats = { streak: 2, lastPlayedOn: ISLAND, runs: 2, wins: 1 };
  let now: number;
  let redis: FakeRedis;
  let store: RedisStore;
  const later = (days: number): void => {
    now += days * DAY;
  };

  // The island opens at 00:00 on 2026-12-01, so its first 30-day period ends at 00:00 on 2026-12-31.
  beforeEach(async () => {
    now = Date.parse('2026-12-01T12:00:00Z');
    redis = new FakeRedis(() => now);
    store = new RedisStore(redis, () => now);
    await store.createRun(run());
    await store.addRoute(ISLAND, route('t2_ann'));
    await store.setWinner(ISLAND, route('t2_ann'));
    await store.saveStats('t2_ann', stats);
    await store.claimComment(ISLAND, 't2_ann');
    await store.setComment(ISLAND, 't2_ann', { id: 't1_c1', url: 'https://reddit.test/c1' });
    await store.pinIslandRules(ISLAND, { twist: 'fog', config: {} as never });
    await store.setPostIsland('t3_post', ISLAND);
    await store.setIslandPost(ISLAND, 't3_post');
    await store.setPostThread('t3_post', 't1_thread');
    await store.pinFirstIsland(ISLAND);
  });

  it('keeps everything about a player until the island\'s 30 days are up', async () => {
    later(29);
    expect(await store.getRun(ISLAND, 't2_ann', false)).not.toBeNull();
    expect(await store.getRoute(ISLAND, 't2_ann')).not.toBeNull();
    expect(await store.leaderboard(ISLAND, 10)).toHaveLength(1);
    expect(await store.recentRoutes(ISLAND, 10)).toHaveLength(1);
    expect((await store.landings(ISLAND))[16]).toBe(1);
    expect(await store.getWinner(ISLAND)).not.toBeNull();
    expect(await store.getStats('t2_ann')).toEqual(stats);
    expect(await store.hasCommented(ISLAND, 't2_ann')).toBe(true);
    expect(await store.getCommentUrl(ISLAND, 't2_ann')).toBe('https://reddit.test/c1');
  });

  it('forgets everything about a player once they are', async () => {
    later(31);
    expect(await store.getRun(ISLAND, 't2_ann', false)).toBeNull();
    expect(await store.getRoute(ISLAND, 't2_ann')).toBeNull();
    expect(await store.routeCount(ISLAND)).toBe(0);
    expect((await store.landings(ISLAND)).every(count => count === 0)).toBe(true);
    expect(await store.getWinner(ISLAND)).toBeNull();
    expect(await store.getStats('t2_ann')).toEqual({ streak: 0, lastPlayedOn: null, runs: 0, wins: 0 });
    expect(await store.hasCommented(ISLAND, 't2_ann')).toBe(false);
    expect(await store.getCommentUrl(ISLAND, 't2_ann')).toBeNull();
    // The sets that order the leaderboard hold user ids too, so they must be gone, not just unreadable.
    expect(await redis.zRange(`fc:board:${ISLAND}`, 0, -1, { by: 'rank' })).toEqual([]);
    expect(await redis.zRange(`fc:recent:${ISLAND}`, 0, -1, { by: 'rank' })).toEqual([]);
    expect(await redis.get(`fc:gate:${ISLAND}:t2_ann`)).toBeUndefined();
    expect(await redis.get('fc:comment:t1_c1')).toBeUndefined();
  });

  it('keeps what is not about a player', async () => {
    later(400);
    expect((await store.pinIslandRules(ISLAND, { twist: 'none', config: {} as never })).twist).toBe('fog');
    expect(await store.getPostIsland('t3_post')).toBe(ISLAND);
    expect(await store.getIslandPost(ISLAND)).toBe('t3_post');
    expect(await store.getPostThread('t3_post')).toBe('t1_thread');
    expect(await store.pinFirstIsland('2027-01-01')).toBe(ISLAND);
  });

  it('forgets a whole island at one moment, however late in its 30 days something was written', async () => {
    later(20);
    expect(await store.saveRun(run({ choices: [16] }), 0)).toBe(true);
    expect(await store.addRoute(ISLAND, route('t2_bob', { finishedAt: now }))).toBe(true);
    expect(await store.createRun(run({ userId: 't2_bob', practice: true, finished: true, startedAt: now }))).toBe(true);
    expect(await store.createRun(run({ userId: 't2_bob', practice: true, startedAt: now + 1 }))).toBe(true);
    expect(await store.claimComment(ISLAND, 't2_ann')).toBe(false);
    expect(await store.setWinner(ISLAND, route('t2_bob'))).toBe(false);
    later(9);
    expect((await store.getRun(ISLAND, 't2_ann', false))?.choices).toEqual([16]);
    expect(await store.routeCount(ISLAND)).toBe(2);
    later(1);
    expect(await store.getRun(ISLAND, 't2_ann', false)).toBeNull();
    expect(await store.getRun(ISLAND, 't2_bob', true)).toBeNull();
    expect(await store.routeCount(ISLAND)).toBe(0);
    expect(await store.getRoute(ISLAND, 't2_bob')).toBeNull();
    expect(await store.hasCommented(ISLAND, 't2_ann')).toBe(false);
    expect(await store.getWinner(ISLAND)).toBeNull();
    expect(await redis.zRange(`fc:board:${ISLAND}`, 0, -1, { by: 'rank' })).toEqual([]);
    expect(await redis.get(`fc:gate:${ISLAND}:t2_bob`)).toBeUndefined();
  });

  it('keeps a player\'s streak and counts for 30 days after they were last saved', async () => {
    later(20);
    await store.saveStats('t2_ann', { ...stats, runs: 3 });
    later(29);
    expect((await store.getStats('t2_ann')).runs).toBe(3);
    later(2);
    expect((await store.getStats('t2_ann')).runs).toBe(0);
  });

  it('gives an island played after its 30 days a fresh 30 days, with nothing left over', async () => {
    later(40);
    expect(await store.createRun(run({ startedAt: now }))).toBe(true);
    expect(await store.addRoute(ISLAND, route('t2_ann', { finishedAt: now }))).toBe(true);
    expect(await store.routeCount(ISLAND)).toBe(1);
    expect(await store.leaderboard(ISLAND, 10)).toHaveLength(1);
    expect(await store.claimComment(ISLAND, 't2_ann')).toBe(true);
    later(19);
    expect(await store.getRoute(ISLAND, 't2_ann')).not.toBeNull();
    later(1);
    expect(await store.getRoute(ISLAND, 't2_ann')).toBeNull();
    expect(await store.getRun(ISLAND, 't2_ann', false)).toBeNull();
  });

  it('forgets the index from a comment back to its player along with the rest', async () => {
    later(31);
    await store.claimComment(ISLAND, 't2_ann');
    await store.removeComment('t1_c1', 't3_post');
    expect(await store.hasCommented(ISLAND, 't2_ann')).toBe(true);
  });
});

describe('a returning player on an island others kept playing', () => {
  it('never gets a second row on the leaderboard', async () => {
    let now = Date.parse('2026-12-01T12:00:00Z');
    const store = new RedisStore(new FakeRedis(() => now), () => now);
    const service = new GameService(store, 'test-secret');
    const at = (name: string) => ({ userId: `t2_${name}`, username: name, now });
    await playOut(service, at('ann'), ISLAND, greedy);
    now += 10 * 86_400_000;
    await playOut(service, at('bob'), ISLAND, greedy);
    now += 21 * 86_400_000;
    await playOut(service, at('ann'), ISLAND, greedy);
    const board = await store.leaderboard(ISLAND, 10);
    expect(board.map(entry => entry.username)).toEqual(['ann']);
    expect(await store.routeCount(ISLAND)).toBe(1);
    expect((await store.landings(ISLAND)).reduce((sum, count) => sum + count, 0)).toBe(1);
  });
});
