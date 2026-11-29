import { randomBytes } from 'node:crypto';
import { Hono } from 'hono';
import { serve } from '@hono/node-server';
import { createServer, getServerPort, redis } from '@devvit/web/server';
import { keyedWith } from './game/daily';
import { createDailyPost, islandForPost, runDailyJob } from './game/posts';
import { RedisStore } from './game/redisStore';
import { ensureSecret } from './game/secret';
import { GameService } from './game/service';
import { currentPostId, currentSession, currentSubredditName, submitPost } from './platform';
import { createGameApi } from './routes/game';
import { createInternalApi } from './routes/internal';

const store = new RedisStore(redis);

/** The installation's secret, read once per server instance. A failed read is tried again next time. */
let secretPromise: Promise<string> | undefined;
function secret(): Promise<string> {
  secretPromise ??= ensureSecret(redis, () => randomBytes(32).toString('hex')).catch((error: unknown) => {
    secretPromise = undefined;
    throw error;
  });
  return secretPromise;
}

const service = async (): Promise<GameService> => new GameService(store, await secret());
const postDeps = async () => ({ store, keyed: keyedWith(await secret()), submit: submitPost, service: await service() });

const app = new Hono();

app.route(
  '/api',
  createGameApi({
    service,
    session: () => currentSession(Date.now()),
    islandId: async () => {
      const postId = currentPostId();
      return postId ? islandForPost(store, postId, Date.now()) : null;
    },
    now: () => Date.now(),
  }),
);

app.route(
  '/internal',
  createInternalApi({
    runDailyJob: async now => runDailyJob(await postDeps(), now),
    createPostNow: async now => (await createDailyPost(await postDeps(), now, true)).postId,
    subredditName: currentSubredditName,
    now: () => Date.now(),
  }),
);

serve({
  fetch: app.fetch,
  createServer,
  port: getServerPort(),
});
