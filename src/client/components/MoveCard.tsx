import type { Cell } from '../../shared/engine/grid';
import type { RunSnapshot } from '../../shared/protocol';
import { briefing, coachLine, roundLabel, squareIntel } from '../copy';
import { RoundCard } from './RoundCard';

type MoveCardProps = {
  snapshot: RunSnapshot;
  selected: Cell | null;
};

/** The card under the map: the square being weighed up, else the round just played, else the briefing. */
export const MoveCard = ({ snapshot, selected }: MoveCardProps) => {
  const { board, rounds, seats, coach } = snapshot;
  const lastRound = rounds.at(-1);
  const coaching = coach ? (
    <p className="fc-coach">
      <b>First run:</b> {coachLine(board, selected !== null)}
    </p>
  ) : null;

  if (selected !== null) {
    const intel = squareIntel(board, selected);
    return (
      <div className="fc-card" aria-live="polite">
        <span className="fc-cap">{intel.title}</span>
        <p className="fc-lead">{intel.gear}</p>
        <p className="fc-line">{intel.crowd}</p>
        {coaching}
      </div>
    );
  }

  if (lastRound) {
    return (
      <div className="fc-card" aria-live="polite">
        <RoundCard view={lastRound} seats={seats} ahead={briefing(board)} coach={coach ? coachLine(board, false) : null} />
      </div>
    );
  }

  const [lead, ...rest] = briefing(board);
  return (
    <div className="fc-card" aria-live="polite">
      <span className="fc-cap">{roundLabel(board.round)}</span>
      <p className="fc-lead">{lead}</p>
      <ul className="fc-list">
        {rest.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      {coaching}
    </div>
  );
};
