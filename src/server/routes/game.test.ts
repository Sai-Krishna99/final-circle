import { beforeEach, describe, expect, it } from 'vitest';
import { CELL_COUNT, distance, type Cell } from '../../shared/engine/grid';
import type { ApiError, MoveRequest, ResultsView, RunSnapshot, StartCard } from '../../shared/protocol';
import { dailyIsland, keyedWith } from '../game/daily';
import { MemoryStore } from '../game/memoryStore';
import { GameService, type Session } from '../game/service';
import { DAY1, during } from '../game/serviceTesting';
import { createGameApi } from './game';

const SECRET = 'test-secret';
const last = dailyIsland(keyedWith(SECRET), DAY1).island.lastSquare;
const far = Array.from({ length: CELL_COUNT }, (_, cell) => cell).find(cell => distance(cell, last) >= 3) as Cell;
const ann: Session = { userId: 't2_ann', username: 'ann', now: during(DAY1) };

let store: MemoryStore;
let who: Session | null;
let island: string | null;
let app: ReturnType<typeof createGameApi>;
let bodies: string[];
let comments: string[];
let commentFails: boolean;

beforeEach(() => {
  store = new MemoryStore();
  who = ann;
  island = DAY1;
  bodies = [];
  comments = [];
  commentFails = false;
  const service = new GameService(store, SECRET);
  app = createGameApi({
    service: async () => service,
    session: async () => who,
    islandId: async () => island,
    now: () => during(DAY1),
    postComment: async text => {
      if (commentFails) throw new Error('reddit refused t1_secret');
      comments.push(text);
      return { id: 't1_comment', url: 'https://reddit.test/comment' };
    },
  });
});

async function call<T>(path: string, body?: unknown): Promise<{ status: number; data: T }> {
  const init = body === undefined ? undefined : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: typeof body === 'string' ? body : JSON.stringify(body) };
  const response = await app.request(path, init);
  const text = await response.text();
  bodies.push(text);
  return { status: response.status, data: JSON.parse(text) as T };
}

const move = (request: unknown) => call<RunSnapshot & ApiError>('/move', request);

describe('GET /card', () => {
  it('works for a logged-out visitor and creates no run', async () => {
    who = null;
    const { status, data } = await call<StartCard>('/card');
    expect(status).toBe(200);
    expect(data).toMatchObject({ loggedIn: false, played: 0, inProgress: false });
    expect(data.island.id).toBe(DAY1);
  });

  it('tells a logged-in player whether a run is in progress', async () => {
    await call('/run');
    expect((await call<StartCard>('/card')).data).toMatchObject({ loggedIn: true, inProgress: true });
  });
});

describe('who may play', () => {
  it('refuses run, move and results to a logged-out visitor, storing nothing', async () => {
    who = null;
    for (const result of [await call<ApiError>('/run'), await move({ round: 0, cell: last }), await call<ApiError>('/results')]) {
      expect(result.status).toBe(401);
      expect(result.data.error.code).toBe('login');
    }
    expect(await store.getRun(DAY1, '', false)).toBeNull();
  });

  it('answers 404 on every route when the post has no island', async () => {
    island = null;
    for (const result of [await call<ApiError>('/card'), await call<ApiError>('/run'), await move({ round: 0, cell: last }), await call<ApiError>('/results')]) {
      expect(result.status).toBe(404);
      expect(result.data.error.code).toBe('no-island');
    }
  });
});

describe('playing', () => {
  it('opens a run and plays a round', async () => {
    const opened = await call<RunSnapshot>('/run');
    expect(opened.status).toBe(200);
    expect(opened.data.board.round).toBe(0);
    expect(opened.data.seats[0]).toEqual({ name: 'ann', house: false });
    const moved = await move({ round: 0, cell: last } satisfies MoveRequest);
    expect(moved.status).toBe(200);
    expect(moved.data.board.round).toBe(1);
    expect(moved.data.rounds).toHaveLength(1);
  });

  it('answers 409 for a round that is not the next one and for a move before the run is opened', async () => {
    expect((await move({ round: 0, cell: last })).status).toBe(409);
    await call('/run');
    await move({ round: 0, cell: last });
    const repeat = await move({ round: 0, cell: last });
    expect(repeat.status).toBe(409);
    expect(repeat.data.error.code).toBe('state');
  });

  it('answers 400 for an illegal square', async () => {
    await call('/run');
    await move({ round: 0, cell: last });
    const result = await move({ round: 1, cell: far });
    expect(result.status).toBe(400);
    expect(result.data.error.code).toBe('illegal');
  });

  it('rejects malformed moves with 400 and stores nothing', async () => {
    await call('/run');
    const bad: unknown[] = ['not json', {}, { round: '0', cell: last }, { round: 0, cell: 3.5 }, { round: 0, cell: -1 }, { round: 0, cell: 49 }, { round: 0 }, { cell: last }, { round: 0, cell: last, practice: 'yes' }, [0, last], null, { round: 7, cell: last }];
    for (const body of bad) {
      const result = await move(body);
      expect(result.status, JSON.stringify(body)).toBe(400);
      expect(result.data.error.code, JSON.stringify(body)).toBe('bad-request');
    }
    expect((await store.getRun(DAY1, 't2_ann', false))!.choices).toEqual([]);
  });

  it('plays a whole run to an outcome and then serves results', async () => {
    let snapshot = (await call<RunSnapshot>('/run')).data;
    while (!snapshot.outcome) snapshot = (await move({ round: snapshot.board.round, cell: snapshot.board.legal[0] })).data;
    expect(snapshot.outcome.players).toBe(24);
    const results = await call<ResultsView>('/results');
    expect(results.status).toBe(200);
    expect(results.data.yours).toMatchObject({ username: 'ann', place: snapshot.outcome.place });
    expect(results.data.landings).toHaveLength(49);
  });

  it('keeps practice separate from the official run', async () => {
    expect((await call<ApiError>('/run?practice=1')).status).toBe(409);
    let snapshot = (await call<RunSnapshot>('/run')).data;
    while (!snapshot.outcome) snapshot = (await move({ round: snapshot.board.round, cell: snapshot.board.legal[0] })).data;
    const practice = await call<RunSnapshot>('/run?practice=1');
    expect(practice.data).toMatchObject({ practice: true, outcome: null });
    const moved = await move({ round: 0, cell: last, practice: true });
    expect(moved.data.practice).toBe(true);
    expect(moved.data.board.round).toBe(1);
    expect((await call<RunSnapshot>('/run')).data.outcome).not.toBeNull();
    expect(await store.routeCount(DAY1)).toBe(1);
  });
});

describe('POST /comment', () => {
  const finish = async (): Promise<void> => {
    let snapshot = (await call<RunSnapshot>('/run')).data;
    while (!snapshot.outcome) snapshot = (await move({ round: snapshot.board.round, cell: snapshot.board.legal[0] })).data;
  };
  const comment = () => call<{ posted: true; url: string } & ApiError>('/comment', {});

  it('posts the finished result once', async () => {
    await finish();
    const first = await comment();
    expect(first.status).toBe(200);
    expect(first.data).toEqual({ posted: true, url: 'https://reddit.test/comment' });
    expect(comments).toHaveLength(1);
    expect(comments[0]).toContain('**ann** ');
    const second = await comment();
    expect(second.status).toBe(409);
    expect(second.data.error.code).toBe('state');
    expect(comments).toHaveLength(1);
    expect((await call<ResultsView>('/results')).data).toMatchObject({ commented: true, commentUrl: 'https://reddit.test/comment' });
  });

  it('refuses a visitor who is logged out or has not finished', async () => {
    expect((await comment()).status).toBe(409);
    who = null;
    const anonymous = await comment();
    expect(anonymous.status).toBe(401);
    expect(anonymous.data.error.code).toBe('login');
    expect(comments).toEqual([]);
  });

  it('answers with a plain failure when Reddit refuses, and can be tried again', async () => {
    await finish();
    commentFails = true;
    const failed = await comment();
    expect(failed.status).toBe(500);
    expect(failed.data.error.code).toBe('server');
    expect(JSON.stringify(failed.data)).not.toContain('t1_secret');
    commentFails = false;
    expect((await comment()).status).toBe(200);
  });
});

describe('what is sent', () => {
  it('never sends a seed, a persona or a user id', async () => {
    await call('/card');
    let snapshot = (await call<RunSnapshot>('/run')).data;
    while (!snapshot.outcome) snapshot = (await move({ round: snapshot.board.round, cell: snapshot.board.legal[0] })).data;
    await call('/results');
    await call('/card');
    expect(bodies.length).toBeGreaterThan(5);
    for (const body of bodies) for (const secret of ['seed', 'persona', 't2_', 'userId']) expect(body).not.toContain(secret);
  });

  it('hides the details of an unexpected failure', async () => {
    const broken = createGameApi({
      service: async () => { throw new Error('redis exploded at fc:secret=hunter2'); },
      session: async () => ann,
      islandId: async () => DAY1,
      now: () => during(DAY1),
      postComment: async () => ({ id: 't1_comment', url: 'https://reddit.test/comment' }),
    });
    const response = await broken.request('/run');
    const text = await response.text();
    expect(response.status).toBe(500);
    expect((JSON.parse(text) as ApiError).error.code).toBe('server');
    expect(text).not.toContain('hunter2');
    expect(text).not.toContain('exploded');
  });
});
