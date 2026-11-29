import { randomBytes } from 'node:crypto';
import { keyedWith } from './daily';
import type { PostDeps } from './posts';
import { RedisStore, type RedisLike } from './redisStore';
import { ensureSecret } from './secret';
import { GameService } from './service';

/**
 * Builds the game on a Redis client. Nothing is remembered between calls: on Reddit one server
 * instance can serve several subreddits, and `redis` talks to whichever one the current request
 * belongs to, so the secret must be read from that installation every time.
 */
export function createGame(redis: RedisLike, submit: (title: string) => Promise<string>, makeSecret: () => string = () => randomBytes(32).toString('hex')) {
  const store = new RedisStore(redis);
  const secret = (): Promise<string> => ensureSecret(redis, makeSecret);
  const service = async (): Promise<GameService> => new GameService(store, await secret());
  const postDeps = async (): Promise<PostDeps & { service: GameService }> => {
    const key = await secret();
    return { store, keyed: keyedWith(key), submit, service: new GameService(store, key) };
  };
  return { store, secret, service, postDeps };
}
