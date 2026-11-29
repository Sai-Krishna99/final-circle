import './index.css';

import { navigateTo } from '@devvit/web/client';
import { StrictMode, useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { Cell } from '../shared/engine/grid';
import type { ResultsView, RunSnapshot } from '../shared/protocol';
import { getResults, getRun, postMove, postResult } from './api';
import { GameScreen } from './components/GameScreen';
import { ResultScreen } from './components/ResultScreen';
import { postOnce, resultsFor, withRecovery } from './flow';

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : 'Something went wrong. Try again.');

export const App = () => {
  const [snapshot, setSnapshot] = useState<RunSnapshot | null>(null);
  const [results, setResults] = useState<ResultsView | null>(null);
  const [selected, setSelected] = useState<Cell | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // When the run on screen arrived, for the countdown to the next island.
  const [seenAt, setSeenAt] = useState(0);
  const [help, setHelp] = useState(false);
  const [sound, setSound] = useState(false);

  // Runs an action and shows the run it returns. If the screen had fallen out of step with the
  // server (a lost response, a double tap), the run is reloaded so the player can always go on.
  const show = useCallback(async (work: () => Promise<RunSnapshot>, practice: boolean) => {
    setBusy(true);
    setError(null);
    try {
      const { snapshot: next } = await withRecovery(work, () => getRun(practice));
      setSnapshot(next);
      setSeenAt(Date.now());
      setSelected(null);
      if (next.outcome) setResults(await resultsFor(next, getResults));
    } catch (failure) {
      setError(messageOf(failure));
    } finally {
      setBusy(false);
    }
  }, []);

  const comment = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const commentUrl = await postOnce(postResult, getResults);
      setResults((shown) => (shown ? { ...shown, commented: true, commentUrl } : shown));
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
        const finished = await resultsFor(next, getResults);
        if (!current) return;
        setSnapshot(next);
        setSeenAt(Date.now());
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
      <main className="fc-game">
        <p className={error ? 'fc-error' : 'fc-line'}>{error ?? 'Loading the island…'}</p>
        {error ? (
          <button type="button" className="fc-btn" disabled={busy} onClick={() => void show(() => getRun(false), false)}>
            Try again
          </button>
        ) : null}
      </main>
    );
  }

  if (snapshot.board.finished) {
    return <ResultScreen snapshot={snapshot} results={results} busy={busy} error={error} now={seenAt} onPractice={() => void show(() => getRun(true), true)} onOpen={navigateTo} onComment={() => void comment()} />;
  }

  return (
    <GameScreen
      snapshot={snapshot}
      selected={selected}
      busy={busy}
      error={error}
      help={help}
      sound={sound}
      onHelp={setHelp}
      onSound={setSound}
      onSelect={setSelected}
      onConfirm={(cell) => void show(() => postMove({ round: snapshot.board.round, cell, practice: snapshot.practice }), snapshot.practice)}
    />
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
