import { Hono, type Context } from 'hono';
import { CELL_COUNT } from '../../shared/engine/grid';
import { LAST_ROUND } from '../../shared/engine/config';
import { IllegalMoveError } from '../../shared/engine/match';
import type { ApiError, ApiErrorCode, MoveRequest } from '../../shared/protocol';
import { RunStateError, type GameService, type Session } from '../game/service';

/** Everything the routes need from the platform, so they can be tested without it. */
export interface GameApiDeps {
  service(): Promise<GameService>;
  /** Null when the visitor is logged out. */
  session(): Promise<Session | null>;
  /** The island shown by the post being viewed. Null if there is none. */
  islandId(): Promise<string | null>;
  now(): number;
  /** Posts a comment for the visitor on the post being viewed, and returns the comment's id and address. */
  postComment(text: string): Promise<{ id: string; url: string }>;
}

type Status = 400 | 401 | 404 | 409 | 500;

class ApiFailure extends Error {
  constructor(
    readonly status: Status,
    readonly code: ApiErrorCode,
    message: string,
  ) {
    super(message);
  }
}

function failureFor(error: unknown): ApiFailure {
  if (error instanceof ApiFailure) return error;
  if (error instanceof IllegalMoveError) return new ApiFailure(400, 'illegal', 'You cannot move to that square.');
  if (error instanceof RunStateError) return new ApiFailure(409, 'state', error.message);
  console.error('Unexpected game API error:', error);
  return new ApiFailure(500, 'server', 'Something went wrong. Try again.');
}

function isWholeNumber(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
}

/** Reads a move from a request body. Anything that is not exactly a move is a bad request. */
async function readMove(c: Context): Promise<MoveRequest> {
  const body: unknown = await c.req.json().catch(() => null);
  if (typeof body !== 'object' || body === null || Array.isArray(body)) throw new ApiFailure(400, 'bad-request', 'That is not a move.');
  const { round, cell, practice } = body as Record<string, unknown>;
  const valid = isWholeNumber(round, 0, LAST_ROUND) && isWholeNumber(cell, 0, CELL_COUNT - 1) && (practice === undefined || typeof practice === 'boolean');
  if (!valid) throw new ApiFailure(400, 'bad-request', 'That is not a move.');
  return { round, cell, practice: practice === true };
}

/** The routes the game screen calls. Mount at `/api`. */
export function createGameApi(deps: GameApiDeps): Hono {
  const api = new Hono();

  const island = async (): Promise<string> => {
    const islandId = await deps.islandId();
    if (!islandId) throw new ApiFailure(404, 'no-island', 'This post has no island.');
    return islandId;
  };
  const player = async (): Promise<Session> => {
    const session = await deps.session();
    if (!session) throw new ApiFailure(401, 'login', 'Log in to play.');
    return session;
  };
  const respond = async (c: Context, work: () => Promise<object>): Promise<Response> => {
    try {
      return c.json(await work());
    } catch (error) {
      const failure = failureFor(error);
      return c.json<ApiError>({ error: { code: failure.code, message: failure.message } }, failure.status);
    }
  };

  api.get('/card', c =>
    respond(c, async () => {
      const islandId = await island();
      const session = await deps.session();
      return (await deps.service()).card(islandId, deps.now(), session?.userId ?? null);
    }),
  );

  api.get('/run', c =>
    respond(c, async () => {
      const islandId = await island();
      const session = await player();
      return (await deps.service()).open(session, islandId, c.req.query('practice') === '1');
    }),
  );

  api.post('/move', c =>
    respond(c, async () => {
      const islandId = await island();
      const session = await player();
      const move = await readMove(c);
      return (await deps.service()).move(session, islandId, move.round, move.cell, move.practice);
    }),
  );

  api.get('/results', c =>
    respond(c, async () => {
      const islandId = await island();
      const session = await player();
      return (await deps.service()).resultsView(session, islandId);
    }),
  );

  api.post('/comment', c =>
    respond(c, async () => {
      const islandId = await island();
      const session = await player();
      const url = await (await deps.service()).postResult(session, islandId, deps.postComment);
      return { posted: true, url };
    }),
  );

  return api;
}
