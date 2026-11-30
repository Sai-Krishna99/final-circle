import { cellLabel, type Cell } from '../../shared/engine/grid';
import type { RunSnapshot } from '../../shared/protocol';
import { bearing, centre, sideBySide } from '../boardModel';
import { routeSteps, winnerLine, winnerSteps } from '../copy';
import { IslandMap } from './IslandMap';
import { TrigPoint } from './icons';

export type ReviewView = 'route' | 'winner' | 'landings';

type ResultReviewProps = {
  snapshot: RunSnapshot;
  /** Landings per square. Null until they are known. */
  landings: number[] | null;
  view: ReviewView;
  onView: (view: ReviewView) => void;
};

const VIEWS: { view: ReviewView; short: string; full: string }[] = [
  { view: 'route', short: 'Yours', full: 'Yours: your route' },
  { view: 'winner', short: 'Winner', full: 'Winner: the winner\'s route' },
  { view: 'landings', short: 'Landed', full: 'Landed: where everyone landed' },
];

const at = (cell: Cell) => ({ left: `${centre(cell).x}%`, top: `${centre(cell).y}%` });

/** The small map on the result: the player's route, the winner's route, or where everyone landed. */
export const ResultReview = ({ snapshot, landings, view, onView }: ResultReviewProps) => {
  const { island, board, rounds, winner } = snapshot;
  const offered = VIEWS.filter((option) => option.view === 'route' || (option.view === 'winner' ? winner !== null : landings !== null));
  const shown: ReviewView = offered.some((option) => option.view === view) ? view : 'route';
  const rival = shown === 'winner' && winner !== null;
  const mine = rounds.flatMap((round) => (round.cell === null ? [] : [round.cell]));
  const cells = rival ? winner.stops.map((stop) => stop.cell) : mine;
  const steps = rival ? winnerSteps(snapshot) : routeSteps(snapshot);
  const nudges = sideBySide(cells);
  const mark = rival ? ' rival' : '';
  const counts = shown === 'landings' ? landings : null;
  const busiest = counts ? counts.reduce((best, total, cell) => (total > (counts[best] ?? 0) ? cell : best), 0) : 0;

  return (
    <section className="fc-review">
      <IslandMap seed={island.id} summit={board.lastSquare}>
        <span className="fc-summit" style={at(board.lastSquare)}>
          <TrigPoint />
        </span>
        {counts
          ? counts.map((total, cell) =>
              total > 0 ? (
                <span key={cell} className={cell === mine[0] ? 'fc-landed mine' : 'fc-landed'} style={at(cell)}>
                  {total}
                </span>
              ) : null,
            )
          : cells.map((cell, index) => {
              const next = cells[index + 1];
              const leg = next === undefined ? null : bearing(cell, next);
              return leg ? <span key={`leg-${index}`} className={`fc-leg${mark}`} style={{ ...at(cell), width: `${leg.length}%`, transform: `rotate(${leg.angle}deg)` }} /> : null;
            })}
        {counts
          ? null
          : cells.map((cell, index) => (
              <span key={`stop-${index}`} className={`fc-stop${mark}`} style={{ ...at(cell), transform: `translateX(${nudges[index] ?? 0}px)` }}>
                {steps[index]?.tag}
              </span>
            ))}
      </IslandMap>
      <div className="fc-aside">
        {offered.length > 1 ? (
          <div className="fc-views" role="group" aria-label="What the map shows">
            {offered.map((option) => (
              <button
                key={option.view}
                type="button"
                className={option.view === shown ? 'fc-view on' : 'fc-view'}
                aria-label={option.full}
                aria-pressed={option.view === shown}
                onClick={() => onView(option.view)}
              >
                {option.short}
              </button>
            ))}
          </div>
        ) : null}
        {rival ? <p className="fc-small fc-winner-line">{winnerLine(snapshot)}</p> : null}
        <ul className="fc-steps">
          {counts ? (
            <li>
              <b>{cellLabel(busiest)}</b>
              <span>busiest: {counts[busiest]} landed</span>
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
  );
};
