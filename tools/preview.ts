// A local preview of the game screens: the built client served next to the real game service,
// with storage held in memory. Run `npm run preview`, then open http://localhost:5180/game.html.
// Nothing here ships: Reddit serves the app in production.
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';
import { islandIdAt } from '../src/server/game/daily';
import { MemoryStore } from '../src/server/game/memoryStore';
import { GameService } from '../src/server/game/service';
import { greedy, playOut, reckless } from '../src/server/game/serviceTesting';
import { createGameApi } from '../src/server/routes/game';

const PORT = Number(process.env.PORT ?? 5180);
const store = new MemoryStore();
const service = new GameService(store, 'preview-secret');
const islandId = islandIdAt(Date.now());
const player = (name: string) => ({ userId: `t2_${name}`, username: name, now: Date.now() });

// A few finished runs, so there are recorded routes to play against and a leaderboard to read.
const others = ['saltmarsh', 'pine_and_tar', 'quiet_otter', 'drift_marlow'];
for (const [index, name] of others.entries()) await playOut(service, player(name), islandId, index % 2 === 0 ? greedy : reckless);

const app = new Hono();
app.route(
  '/api',
  createGameApi({
    service: async () => service,
    session: async () => player(process.env.PREVIEW_USER ?? 'you'),
    islandId: async () => islandId,
    now: () => Date.now(),
  }),
);
app.use('/*', serveStatic({ root: './dist/client' }));

serve({ fetch: app.fetch, port: PORT });
console.log(`Preview: http://localhost:${PORT}/game.html and /splash.html (island ${islandId})`);
