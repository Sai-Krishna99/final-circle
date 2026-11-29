import { createHmac } from 'node:crypto';
import { Hono } from 'hono';
import { context, reddit, redis } from '@devvit/web/server';

/**
 * TEMPORARY. Exercises the storage and runtime features the game depends on and reports what the
 * platform actually returns, so the Redis store can be written against facts. Remove with the
 * template's counter demo.
 */
export const probe = new Hono();

async function attempt<T>(run: () => Promise<T>): Promise<T | { threw: string }> {
  try {
    return await run();
  } catch (error) {
    return { threw: error instanceof Error ? error.message : String(error) };
  }
}

const shown = (value: unknown): unknown => (value === undefined ? '(undefined)' : value);

probe.get('/probe', async (c) => {
  const started = Date.now();
  const p = `probe:${started}`;
  const out: Record<string, unknown> = {};

  out.setNxNew = shown(await attempt(() => redis.set(`${p}:a`, '1', { nx: true })));
  out.setNxExisting = shown(await attempt(() => redis.set(`${p}:a`, '2', { nx: true })));
  out.valueAfterSetNx = shown(await redis.get(`${p}:a`));
  out.getMissing = shown(await redis.get(`${p}:missing`));

  out.hSetNxNew = await attempt(() => redis.hSetNX(`${p}:h`, 'f', '1'));
  out.hSetNxExisting = await attempt(() => redis.hSetNX(`${p}:h`, 'f', '2'));
  out.hGetAfterNx = shown(await redis.hGet(`${p}:h`, 'f'));
  out.hGetMissing = shown(await redis.hGet(`${p}:h`, 'nope'));
  out.hIncrBy = [await redis.hIncrBy(`${p}:c`, '16', 1), await redis.hIncrBy(`${p}:c`, '16', 1)];
  out.hGetAll = await redis.hGetAll(`${p}:c`);
  out.hGetAllMissing = await redis.hGetAll(`${p}:none`);
  out.hLen = await redis.hLen(`${p}:c`);

  await redis.zAdd(`${p}:z`, { member: '0002:b', score: 5 }, { member: '0001:a', score: 5 }, { member: '0003:c', score: 1 });
  out.zRangeByRank = await redis.zRange(`${p}:z`, 0, -1, { by: 'rank' });
  out.zRangeByRankReverse = await redis.zRange(`${p}:z`, 0, 1, { by: 'rank', reverse: true });
  out.zCard = await redis.zCard(`${p}:z`);

  const ok = await redis.watch(`${p}:t`);
  await ok.multi();
  await ok.set(`${p}:t`, 'first');
  await ok.hSet(`${p}:th`, { a: '1' });
  out.execOk = shown(await attempt(() => ok.exec()));
  out.valueAfterExecOk = shown(await redis.get(`${p}:t`));

  const clash = await redis.watch(`${p}:t`);
  await redis.set(`${p}:t`, 'changed-outside');
  await clash.multi();
  await clash.set(`${p}:t`, 'from-transaction');
  out.execAfterOutsideChange = shown(await attempt(() => clash.exec()));
  out.valueAfterClash = shown(await redis.get(`${p}:t`));

  out.hmac = createHmac('sha256', 'key').update('The quick brown fox jumps over the lazy dog').digest().readUInt32BE(0);
  out.hmacExpected = 4156326900;
  out.context = {
    userId: shown(context.userId),
    username: shown(await attempt(() => reddit.getCurrentUsername())),
    postId: shown(context.postId),
    subredditName: shown(context.subredditName),
  };
  out.millis = Date.now() - started;

  console.log(`PROBE ${JSON.stringify(out)}`);
  return c.json(out);
});
