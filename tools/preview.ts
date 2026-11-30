// A local preview of the game screens: the built client served next to the real game service,
// with storage held in memory. Run `npm run preview`, then open http://localhost:5180/game.html.
// PREVIEW_DONE=1 opens on a finished run. PREVIEW_OLD=1 shows yesterday's island, with a link to today's.
// PREVIEW_EMPTY=1 seeds no other players, so every opponent is a labelled house player.
// Nothing here ships: Reddit serves the app in production.
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';
import { islandIdAt, previousIslandId } from '../src/server/game/daily';
import { MemoryStore } from '../src/server/game/memoryStore';
import { GameService } from '../src/server/game/service';
import { greedy, playOut, reckless } from '../src/server/game/serviceTesting';
import { createGameApi } from '../src/server/routes/game';

const PORT = Number(process.env.PORT ?? 5180);
const store = new MemoryStore();
const service = new GameService(store, 'preview-secret', postId => `http://localhost:${PORT}/splash.html?post=${postId}`);
const today = islandIdAt(Date.now());
const islandId = process.env.PREVIEW_OLD ? previousIslandId(today) : today;
if (islandId !== today) await store.setIslandPost(today, 't3_today');
const player = (name: string) => ({ userId: `t2_${name}`, username: name, now: Date.now() });

// A few finished runs, so there are recorded routes to play against and a leaderboard to read.
const others = ['saltmarsh', 'pine_and_tar', 'quiet_otter', 'drift_marlow'];
if (!process.env.PREVIEW_EMPTY) for (const [index, name] of others.entries()) await playOut(service, player(name), islandId, index % 2 === 0 ? greedy : reckless);
if (process.env.PREVIEW_DONE) await playOut(service, player(process.env.PREVIEW_USER ?? 'you'), islandId, reckless);

const app = new Hono();
// The build does not put a hash in file names, so a cached file from an older build would break the page.
app.use('/*', async (c, next) => {
  await next();
  c.header('Cache-Control', 'no-store');
});
app.route(
  '/api',
  createGameApi({
    service: async () => service,
    session: async () => player(process.env.PREVIEW_USER ?? 'you'),
    islandId: async () => islandId,
    now: () => Date.now(),
    postComment: async text => {
      console.log(`Comment: ${text}`);
      return { id: 't1_preview', url: `http://localhost:${PORT}/splash.html?comment=1` };
    },
  }),
);
// The screens side by side at the sizes that matter: a tall phone, a short phone, and the feed card narrow and wide.
const frame = (src: string, width: number, height: number): string =>
  `<figure><figcaption>${src} at ${width}x${height}</figcaption><iframe src="${src}" width="${width}" height="${height}"></iframe></figure>`;
app.get('/', c =>
  c.html(
    `<!doctype html><title>Final Circle preview</title><style>body{display:flex;flex-wrap:wrap;gap:24px;margin:24px;font:14px system-ui;background:#888}iframe{border:0;display:block}figure{margin:0}</style>` +
      [844, 776, 741, 700, 640].map(height => frame('/game.html', 390, height)).join('') + frame('/game.html', 360, 640) + frame('/splash.html', 390, 512) + frame('/splash.html', 390, 320) + frame('/splash.html', 720, 512),
  ),
);
app.use('/*', serveStatic({ root: './dist/client' }));

serve({ fetch: app.fetch, port: PORT });
console.log(`Preview: http://localhost:${PORT}/game.html and /splash.html (island ${islandId})`);
