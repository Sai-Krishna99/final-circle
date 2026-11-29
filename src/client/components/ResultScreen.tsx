import { useState } from 'react';
import { configFor } from '../../shared/engine/config';
import { cellLabel, type Cell } from '../../shared/engine/grid';
import type { ResultsView, RunSnapshot } from '../../shared/protocol';
import { TWIST_INFO } from '../../shared/twists';
import { bearing, centre, sideBySide } from '../boardModel';
import { leaderLine, nextIslandIn, nextTimeLine, ordinal, routeSteps, whyLine } from '../copy';
import { IslandMap } from './IslandMap';
import { Heart, TrigPoint } from './icons';

type ResultScreenProps = {
  snapshot: RunSnapshot;
  /** Null when the leaderboard could not be loaded. The result is shown regardless. */
  results: ResultsView | null;
  busy: boolean;
  error: string | null;
  now: number;
  onPractice: () => void;
};

const TOP = 5;
const at = (cell: Cell) => ({ left: `${centre(cell).x}%`, top: `${centre(cell).y}%` });

/** The end of a run: where the player finished, why, the route they took, and how the day stands. */
export const ResultScreen = ({ snapshot, results, busy, error, now, onPractice }: ResultScreenProps) => {
  const [view, setView] = useState<'route' | 'landings'>('route');
  const { outcome, island, board, rounds, seats } = snapshot;
  if (!outcome) return null;

  const stops = rounds.flatMap((round) => (round.cell === null ? [] : [{ round: round.round, cell: round.cell }]));
  const steps = routeSteps(snapshot);
  const nudges = sideBySide(stops.map((stop) => stop.cell));
  const landings = results?.landings ?? null;
  const showLandings = view === 'landings' && landings !== null;
  const busiest = landings ? landings.reduce((best, total, cell) => (total > (landings[best] ?? 0) ? cell : best), 0) : 0;
  const fullHearts = Math.max(configFor(island.twist).hearts, outcome.hearts);
  const me = seats[0]?.name;
  const rank = results?.yours?.rank ?? null;
  // Five rows at most: the player's own row takes the last place when they are further down.
  const listed = rank !== null && rank > TOP ? TOP - 1 : TOP;

  return (
    <main className="fc-game fc-result">
      <header className="fc-head">
        <div className="fc-title">
          <span className="fc-cap">
            Island {island.number} · {TWIST_INFO[island.twist].label}
          </span>
          <h1 className="fc-name">{island.name}</h1>
        </div>
        <span className="fc-cap fc-tag">{snapshot.practice ? 'Practice run' : 'Official run'}</span>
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
              <span className="fc-stat-value" role="img" aria-label={`${outcome.hearts} of ${fullHearts} hearts left`}>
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

      <section className="fc-review">
        <IslandMap seed={island.id} summit={board.lastSquare}>
          <span className="fc-summit" style={at(board.lastSquare)}>
            <TrigPoint />
          </span>
          {showLandings
            ? landings.map((total, cell) =>
                total > 0 ? (
                  <span key={cell} className={cell === stops[0]?.cell ? 'fc-landed mine' : 'fc-landed'} style={at(cell)}>
                    {total}
                  </span>
                ) : null,
              )
            : stops.map((stop, index) => {
                const next = stops[index + 1];
                const leg = next ? bearing(stop.cell, next.cell) : null;
                return leg ? <span key={`leg-${stop.round}`} className="fc-leg" style={{ ...at(stop.cell), width: `${leg.length}%`, transform: `rotate(${leg.angle}deg)` }} /> : null;
              })}
          {showLandings
            ? null
            : stops.map((stop, index) => (
                <span key={`stop-${stop.round}`} className="fc-stop" style={{ ...at(stop.cell), transform: `translateX(${nudges[index] ?? 0}px)` }}>
                  {steps[index]?.tag}
                </span>
              ))}
        </IslandMap>
        <div className="fc-aside">
          <button type="button" className={view === 'route' ? 'fc-toggle on' : 'fc-toggle'} aria-pressed={view === 'route'} onClick={() => setView('route')}>
            Your route
          </button>
          {landings ? (
            <button type="button" className={showLandings ? 'fc-toggle on' : 'fc-toggle'} aria-pressed={showLandings} onClick={() => setView('landings')}>
              Where everyone landed
            </button>
          ) : null}
          <ul className="fc-steps">
            {showLandings ? (
              <li>
                <b>{cellLabel(busiest)}</b>
                <span>busiest: {landings[busiest]} landed</span>
              </li>
            ) : (
              steps.map((step) => (
                <li key={step.tag}>
                  <b>
                    {step.tag} {step.where}
                  </b>
                  <span>{step.what}</span>
                </li>
              ))
            )}
          </ul>
        </div>
      </section>

      {results ? (
        <section className="fc-board-list">
          <div className="fc-head">
            <span className="fc-cap">Leaderboard</span>
            <span className="fc-cap">{results.played} played</span>
          </div>
          <ol className="fc-rows">
            {results.leaderboard.slice(0, listed).map((row, index) => (
              <li key={`${row.username}-${index}`} className={row.username === me ? 'fc-row mine' : 'fc-row'}>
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
        <button type="button" className="fc-btn2" disabled={busy} onClick={onPractice}>
          {busy ? 'Working…' : snapshot.practice ? 'Practise again' : 'Practise this island'}
        </button>
        <span className="fc-small">
          {results && results.stats.streak > 1 ? `Streak: ${results.stats.streak} days. ` : ''}
          Next island in {nextIslandIn(now)}.
        </span>
      </footer>
    </main>
  );
};
