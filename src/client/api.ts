import type { ApiError, ApiErrorCode, MoveRequest, ResultsView, RunSnapshot, StartCard } from '../shared/protocol';

/** A request the server refused, with the reason it gave. */
export class ApiFailure extends Error {
  constructor(
    readonly code: ApiErrorCode,
    message: string,
  ) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, init);
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const failure = (data as ApiError | null)?.error;
    throw new ApiFailure(failure?.code ?? 'server', failure?.message ?? 'Something went wrong. Try again.');
  }
  return data as T;
}

export const getCard = (): Promise<StartCard> => request<StartCard>('/api/card');
export const getRun = (practice: boolean): Promise<RunSnapshot> => request<RunSnapshot>(practice ? '/api/run?practice=1' : '/api/run');
export const getResults = (): Promise<ResultsView> => request<ResultsView>('/api/results');
export const postResult = (): Promise<{ posted: true; url: string }> => request<{ posted: true; url: string }>('/api/comment', { method: 'POST' });
export const postMove = (move: MoveRequest): Promise<RunSnapshot> =>
  request<RunSnapshot>('/api/move', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(move) });
