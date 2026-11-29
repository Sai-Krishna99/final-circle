import { useRef, useState } from 'react';
import type { ResultsView, RunSnapshot } from '../../shared/protocol';
import { TWIST_INFO } from '../../shared/twists';
import {
  leaderLine,
  nextIslandIn,
  nextTimeLine,
  ordinal,
  todayLabel,
  whyLine,
} from '../copy';
import { HelpSheet } from './HelpSheet';
import { ResultReview, type ReviewView } from './ResultReview';
import { Heart, Speaker } from './icons';

type ResultScreenProps = {
  snapshot: RunSnapshot;
  /** Null when the leaderboard could not be loaded. The result is shown regardless. */
  results: ResultsView | null;
  busy: boolean;
  error: string | null;
  now: number;
  /** The "How it works" sheet is open. */
  help: boolean;
  onHelp: (open: boolean) => void;
  /** Opens a message to the subreddit's moderators, from the help sheet. Null where the subreddit is not known. */
  onReport: (() => void) | null;
  /** Sound is on. It is off until the player turns it on. */
  sound: boolean;
  onSound: (on: boolean) => void;
  onPractice: () => void;
  /** Opens a Reddit address: today's post, or the player's own comment. */
  onOpen: (url: string) => void;
  /** Posts the result as a comment. Only offered for an official run. */
  onComment: () => void;
};

const TOP = 5;

/** The end of a run: where the player finished, why, the route they took, and how the day stands. */
export const ResultScreen = ({
  snapshot,
  results,
  busy,
  error,
  now,
  help,
  onHelp,
  sound,
  onSound,
  onPractice,
  onOpen,
  onComment,
  onReport,
}: ResultScreenProps) => {
  const helpButton = useRef<HTMLButtonElement>(null);
  const [view, setView] = useState<ReviewView>('route');
  const { outcome, island, seats } = snapshot;
  if (!outcome) return null;

  const fullHearts = Math.max(island.hearts, outcome.hearts);
  const me = seats[0]?.name;
  const today = results?.today ?? null;
  const canComment =
    !snapshot.practice && results !== null && results.yours !== null;
  const commentUrl = results?.commented ? results.commentUrl : null;
  const streak =
    results && results.stats.streak > 1
      ? `Streak: ${results.stats.streak} days. `
      : '';
  const rank = results?.yours?.rank ?? null;
  // Five rows at most: the player's own row takes the last place when they are further down.
  const listed = rank !== null && rank > TOP ? TOP - 1 : TOP;

  return (
    <main className="fc-game fc-result">
      <div className="fc-under" inert={help}>
        <header className="fc-head">
          <div className="fc-title">
            <span className="fc-cap">
              Island {island.number} · {TWIST_INFO[island.twist].label}
              {snapshot.practice ? ' · Practice' : ''}
            </span>
            <h1 className="fc-name">{island.name}</h1>
          </div>
          <div className="fc-head-tools">
            <button
              ref={helpButton}
              type="button"
              className="fc-tool small"
              aria-label="How it works"
              aria-expanded={help}
              onClick={() => onHelp(true)}
            >
              ?
            </button>
            <button
              type="button"
              className="fc-tool small"
              aria-label="Sound"
              aria-pressed={sound}
              onClick={() => onSound(!sound)}
            >
              <Speaker on={sound} />
            </button>
          </div>
        </header>

        <section className="fc-outcome">
          <div className="fc-head">
            <div className="fc-place">
              <span>{ordinal(outcome.place)}</span>
              <span className="fc-place-notes">
                {outcome.shared ? <span className="fc-cap">Joint</span> : null}
                <span className="fc-cap">of {outcome.players}</span>
              </span>
            </div>
            <div className="fc-stats">
              <div className="fc-stat">
                <span className="fc-stat-value">
                  <span className="fc-gear-mark" />
                  <span className="fc-num">{outcome.gear}</span>
                </span>
                <span className="fc-cap">Gear</span>
              </div>
              <div className="fc-stat">
                <span
                  className="fc-stat-value"
                  role="img"
                  aria-label={`${outcome.hearts} of ${fullHearts} hearts left`}
                >
                  {Array.from({ length: fullHearts }, (_, index) => (
                    <Heart key={index} lost={index >= outcome.hearts} />
                  ))}
                </span>
                <span className="fc-cap">Hearts</span>
              </div>
            </div>
          </div>
          <p className="fc-line">
            <b>Why:</b> {whyLine(snapshot)}
          </p>
          <p className="fc-line">
            <b>Next time:</b> {nextTimeLine(snapshot)}
          </p>
        </section>

        <ResultReview
          snapshot={snapshot}
          landings={results?.landings ?? null}
          view={view}
          onView={setView}
        />

        {results ? (
          <section className="fc-board-list">
            <div className="fc-head">
              <span className="fc-cap">Leaderboard</span>
              <span className="fc-cap">{results.played} played</span>
            </div>
            <ol className="fc-rows">
              {results.leaderboard.slice(0, listed).map((row, index) => (
                <li
                  key={`${row.username}-${index}`}
                  className={row.username === me ? 'fc-row mine' : 'fc-row'}
                >
                  <span className="fc-rank">{index + 1}</span>
                  <span className="fc-who">{row.username}</span>
                  <span className="fc-gear">{leaderLine(row)}</span>
                </li>
              ))}
              {results.yours && rank !== null && rank > TOP ? (
                <li className="fc-row mine">
                  <span className="fc-rank">{rank}</span>
                  <span className="fc-who">{results.yours.username}</span>
                  <span className="fc-gear">{leaderLine(results.yours)}</span>
                </li>
              ) : null}
            </ol>
          </section>
        ) : null}

        {error ? <p className="fc-error">{error}</p> : null}
        <footer className="fc-foot">
          <div className="fc-foot-actions">
            <button
              type="button"
              className="fc-btn2"
              disabled={busy}
              onClick={onPractice}
            >
              Play again (practice)
            </button>
            {canComment && commentUrl ? (
              <button
                type="button"
                className="fc-btn2"
                onClick={() => onOpen(commentUrl)}
              >
                See your comment
              </button>
            ) : canComment ? (
              <button
                type="button"
                className="fc-btn2"
                disabled={busy || results.commented}
                onClick={onComment}
              >
                {results.commented
                  ? 'Posted to the comments'
                  : 'Post result as comment'}
              </button>
            ) : null}
          </div>
          <span className="fc-small">
            {streak}
            {today ? (
              <button
                type="button"
                className="fc-link"
                onClick={() => onOpen(today.url)}
              >
                {todayLabel(today)}
              </button>
            ) : (
              `Next island in ${nextIslandIn(now)}.`
            )}
          </span>
        </footer>
      </div>
      {help ? (
        <HelpSheet
          island={island}
          onReport={onReport}
          onClose={() => {
            onHelp(false);
            helpButton.current?.focus();
          }}
        />
      ) : null}
    </main>
  );
};
