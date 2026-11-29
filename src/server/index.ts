import { Hono } from 'hono';
import { serve } from '@hono/node-server';
import { createServer, getServerPort, redis } from '@devvit/web/server';
import { createGame } from './game/compose';
import { createDailyPost, islandForPost, postUrl, runDailyJob } from './game/posts';
import { currentPostId, currentSession, currentSubredditName, setUserFlair, startThread, submitPost, submitUserComment } from './platform';
import { createGameApi } from './routes/game';
import { createInternalApi } from './routes/internal';

// `redis` reaches the installation of whichever request is running, so nothing is cached here.
const game = createGame(redis, { submit: submitPost, startThread, setFlair: setUserFlair, postUrl: postId => postUrl(currentSubredditName(), postId) });

const app = new Hono();

app.route(
  '/api',
  createGameApi({
    service: game.service,
    session: () => currentSession(Date.now()),
    islandId: async () => {
      const postId = currentPostId();
      return postId ? islandForPost(game.store, postId, Date.now()) : null;
    },
    now: () => Date.now(),
    // A result is a reply to the post's results thread when it has one, else a comment on the post.
    postComment: async text => {
      const postId = currentPostId();
      if (!postId) throw new Error('There is no post to comment on.');
      return submitUserComment((await game.store.getPostThread(postId)) ?? postId, text);
    },
  }),
);

app.route(
  '/internal',
  createInternalApi({
    runDailyJob: async now => runDailyJob(await game.postDeps(), now),
    createPostNow: async now => (await createDailyPost(await game.postDeps(), now, true)).postId,
    subredditName: currentSubredditName,
    now: () => Date.now(),
    removePost: postId => game.store.removePost(postId),
    removeComment: (commentId, postId) => game.store.removeComment(commentId, postId),
  }),
);

serve({
  fetch: app.fetch,
  createServer,
  port: getServerPort(),
});
