import './index.css';

import { context, navigateTo } from '@devvit/web/client';
import { StrictMode, useCallback, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { Cell } from '../shared/engine/grid';
import type { ResultsView, RunSnapshot } from '../shared/protocol';
import { getResults, getRun, postMove, postResult } from './api';
import { play, unlock } from './audio';
import { GameScreen } from './components/GameScreen';
import { ResultScreen } from './components/ResultScreen';
import { cueFor } from './cues';
import { postOnce, resultsFor, withRecovery } from './flow';
import { reportUrl } from './legal';
import { deviceStorage, readSound, writeSound } from './soundPref';

/** A message to this subreddit's moderators, or null where Reddit does not say which subreddit this is (the local preview). */
function reportProblem(): (() => void) | null {
  try {
    const name = context.subredditName;
    return name ? () => navigateTo(reportUrl(name)) : null;
  } catch {
    return null;
  }
}

const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : 'Something went wrong. Try again.';

export const App = () => {
  const [snapshot, setSnapshot] = useState<RunSnapshot | null>(null);
  const [results, setResults] = useState<ResultsView | null>(null);
  const [selected, setSelected] = useState<Cell | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // When the run on screen arrived, for the countdown to the next island.
  const [seenAt, setSeenAt] = useState(0);
  // The help sheet belongs to the run it was opened on: when another run or round arrives, it is closed.
  const [helpOn, setHelpOn] = useState<RunSnapshot | null>(null);
  // Off until the player turns it on. The refs let the callbacks below see the latest values.
  const [sound, setSound] = useState(() => readSound(deviceStorage()));
  const soundOn = useRef(sound);
  const heard = useRef<RunSnapshot | null>(null);

  // Plays the sound for a run that has just arrived, if there is one to play.
  const hear = useCallback((next: RunSnapshot) => {
    const cue = soundOn.current ? cueFor(heard.current, next) : null;
    heard.current = next;
    if (cue) play(cue);
  }, []);

  const toggleSound = useCallback((on: boolean) => {
    soundOn.current = on;
    setSound(on);
    writeSound(deviceStorage(), on);
    if (on) {
      unlock();
      play('tap');
    }
  }, []);

  // Runs an action and shows the run it returns. If the screen had fallen out of step with the
  // server (a lost response, a double tap), the run is reloaded so the player can always go on.
  const show = useCallback(
    async (work: () => Promise<RunSnapshot>, practice: boolean) => {
      setBusy(true);
      setError(null);
      try {
        const { snapshot: next } = await withRecovery(work, () =>
          getRun(practice)
        );
        hear(next);
        setSnapshot(next);
        setSeenAt(Date.now());
        setSelected(null);
        if (next.outcome) setResults(await resultsFor(next, getResults));
      } catch (failure) {
        setError(messageOf(failure));
      } finally {
        setBusy(false);
      }
    },
    [hear]
  );

  const comment = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const commentUrl = await postOnce(postResult, getResults);
      setResults((shown) =>
        shown ? { ...shown, commented: true, commentUrl } : shown
      );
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
        hear(next);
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
  }, [hear]);

  if (!snapshot) {
    return (
      <main className="fc-game">
        <p className={error ? 'fc-error' : 'fc-line'}>
          {error ?? 'Loading the island…'}
        </p>
        {error ? (
          <button
            type="button"
            className="fc-btn"
            disabled={busy}
            onClick={() => void show(() => getRun(false), false)}
          >
            Try again
          </button>
        ) : null}
      </main>
    );
  }

  const onReport = reportProblem();
  const help = helpOn === snapshot;
  const setHelp = (open: boolean): void => setHelpOn(open ? snapshot : null);

  if (snapshot.board.finished) {
    return (
      <ResultScreen
        snapshot={snapshot}
        results={results}
        busy={busy}
        error={error}
        now={seenAt}
        help={help}
        onHelp={setHelp}
        onReport={onReport}
        sound={sound}
        onSound={toggleSound}
        onPractice={() => void show(() => getRun(true), true)}
        onOpen={navigateTo}
        onComment={() => void comment()}
      />
    );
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
      onReport={onReport}
      onSound={toggleSound}
      onSelect={(cell) => {
        setSelected(cell);
        if (soundOn.current) play('tap');
      }}
      onConfirm={(cell) => {
        // The tap is the moment a browser lets sound start, so the round's sound can play when it arrives.
        if (soundOn.current) unlock();
        void show(
          () =>
            postMove({
              round: snapshot.board.round,
              cell,
              practice: snapshot.practice,
            }),
          snapshot.practice
        );
      }}
    />
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
