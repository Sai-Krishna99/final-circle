import './index.css';

import { StrictMode, useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { LAST_ROUND } from '../shared/engine/config';
import type { Cell } from '../shared/engine/grid';
import type { ResultsView, RunSnapshot } from '../shared/protocol';
import { TWIST_INFO } from '../shared/twists';
import { getResults, getRun, postMove } from './api';
import { Board } from './components/Board';
import { ResultCard } from './components/ResultCard';
import { RoundCard } from './components/RoundCard';
import { withRecovery } from './flow';
import { actionLabel, roundLabel } from './copy';

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : 'Something went wrong. Try again.');

export const App = () => {
  const [snapshot, setSnapshot] = useState<RunSnapshot | null>(null);
  const [results, setResults] = useState<ResultsView | null>(null);
  const [selected, setSelected] = useState<Cell | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Runs an action and shows the run it returns. If the screen had fallen out of step with the
  // server (a lost response, a double tap), the run is reloaded so the player can always go on.
  const show = useCallback(async (work: () => Promise<RunSnapshot>, practice: boolean) => {
    setBusy(true);
    setError(null);
    try {
      const { snapshot: next } = await withRecovery(work, () => getRun(practice));
      setSnapshot(next);
      setSelected(null);
      // The result still shows if the leaderboard cannot be fetched.
      if (next.outcome) setResults(await getResults().catch(() => null));
    } catch (failure) {
      setError(messageOf(failure));
    } finally {
      setBusy(false);
    }
  }, []);

  // The first load. State is only set from the promise callbacks, never synchronously in the effect.
  useEffect(() => {
    let current = true;
    getRun(false)
      .then(async (next) => {
        const finished = next.outcome ? await getResults() : null;
        if (!current) return;
        setSnapshot(next);
        setResults(finished);
      })
      .catch((failure: unknown) => {
        if (current) setError(messageOf(failure));
      })
      .finally(() => {
        if (current) setBusy(false);
      });
    return () => {
      current = false;
    };
  }, []);

  if (!snapshot) {
    return (
      <main className="flex flex-col items-start gap-2 p-4 text-sm text-slate-900 dark:text-slate-100">
        <p>{error ?? 'Loading the island...'}</p>
        {error ? (
          <button type="button" disabled={busy} onClick={() => void show(() => getRun(false), false)} className="rounded bg-orange-600 px-4 py-2 font-semibold text-white disabled:opacity-40">
            Try again
          </button>
        ) : null}
      </main>
    );
  }

  const { board, island } = snapshot;
  const target = board.round === LAST_ROUND ? board.lastSquare : selected;
  const lastRound = snapshot.rounds.at(-1);
  const hearts = '♥'.repeat(board.you.hearts) || '–';

  return (
    <main className="mx-auto flex min-h-screen max-w-[420px] flex-col gap-2 bg-white p-3 text-sm text-slate-900 dark:bg-slate-900 dark:text-slate-100">
      <header>
        <h1 className="text-lg font-bold leading-tight">
          Final Circle #{island.number}: {island.name}
        </h1>
        <p className="text-[12px] text-slate-600 dark:text-slate-400">
          {TWIST_INFO[island.twist].label}. {TWIST_INFO[island.twist].blurb}
          {snapshot.practice ? ' Practice run.' : ''}
        </p>
      </header>
      <div className="flex flex-wrap gap-x-4 border-y border-slate-300 py-1 text-[12px] dark:border-slate-700">
        <span className="font-semibold">{board.finished ? 'Finished' : roundLabel(board.round)}</span>
        <span>
          standing {board.standing}/{board.players}
        </span>
        <span className="text-red-600 dark:text-red-400">{hearts}</span>
        <span>gear {board.you.gear}</span>
      </div>
      <Board board={board} selected={target} onSelect={setSelected} />
      {error ? <p className="text-[13px] font-medium text-red-700 dark:text-red-400">{error}</p> : null}
      {board.finished ? (
        <ResultCard snapshot={snapshot} results={results} busy={busy} onPractice={() => void show(() => getRun(true), true)} />
      ) : (
        <button
          type="button"
          disabled={busy || target === null}
          onClick={() => {
            if (target !== null) void show(() => postMove({ round: board.round, cell: target, practice: snapshot.practice }), snapshot.practice);
          }}
          className="self-start rounded bg-orange-600 px-4 py-2 font-semibold text-white disabled:opacity-40"
        >
          {busy ? 'Working...' : actionLabel(board, target)}
        </button>
      )}
      {lastRound ? <RoundCard view={lastRound} seats={snapshot.seats} /> : null}
    </main>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
