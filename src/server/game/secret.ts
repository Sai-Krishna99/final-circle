import type { RedisLike } from './redisStore';

const SECRET_KEY = 'fc:secret';

/**
 * The installation's secret, from which every seed is derived. Created the first time it is asked
 * for and never changed: changing it would change every island already played.
 */
export async function ensureSecret(redis: RedisLike, make: () => string): Promise<string> {
  const existing = await redis.get(SECRET_KEY);
  if (existing) return existing;
  await redis.set(SECRET_KEY, make(), { nx: true });
  const secret = await redis.get(SECRET_KEY);
  if (!secret) throw new Error('The installation secret could not be stored.');
  return secret;
}
