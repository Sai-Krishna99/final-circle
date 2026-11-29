import { cellLabel } from '../../shared/engine/grid';
import type { SeatName } from '../../shared/protocol';
import type { RosterEntry, RoundView } from '../../shared/view';
import { crateLine, describeRound, roundLabel } from '../copy';

type RoundCardProps = {
  view: RoundView;
  seats: SeatName[];
  /** What to expect from the move that comes next. */
  ahead: string[];
  /** The first-run hint, or null once the player needs none. */
  coach: string | null;
};

const SHOWN = 3;

function fate(entry: RosterEntry): { text: string; tone: string } {
  if (entry.out) return { text: 'Out', tone: ' bad' };
  if (entry.hurt) return { text: '−1 heart', tone: ' bad' };
  if (entry.gained > 0) return { text: `+${entry.gained} gear`, tone: ' good' };
  return { text: 'Held', tone: '' };
}

/**
 * What happened on the player's square in the round just played, and who else was there.
 * The card drops whole lines from the end when it runs out of room, so the order here is the
 * order of importance: what happened to the player, the crate, who was there, then what comes next.
 */
export const RoundCard = ({ view, seats, ahead, coach }: RoundCardProps) => {
  const line = describeRound(view, seats);
  const crates = crateLine(view, seats);
  const shown = view.roster.length > 1 ? view.roster.slice(0, SHOWN) : [];
  const hidden = view.roster.length > 1 ? view.roster.length - shown.length : 0;
  return (
    <>
      <span className="fc-cap">
        {roundLabel(view.round)}
        {view.cell !== null ? ` · ${cellLabel(view.cell)}` : ''}
      </span>
      <p className={`fc-lead${line && line.tone !== 'plain' ? ` ${line.tone}` : ''}`}>{line ? line.text : 'You are out. The match plays on without you.'}</p>
      {crates ? <p className="fc-note">{crates}</p> : null}
      {shown.length > 0 ? (
        <ul className="fc-rows">
          {shown.map((entry) => {
            const end = fate(entry);
            return (
              <li key={entry.seat} className="fc-row">
                <span className={entry.seat === 0 ? 'fc-who you' : 'fc-who'}>{entry.seat === 0 ? 'You' : (seats[entry.seat]?.name ?? 'someone')}</span>
                <span className="fc-gear">{entry.gearBefore} gear</span>
                <span className={`fc-fate${end.tone}`}>{end.text}</span>
              </li>
            );
          })}
          {hidden > 0 ? <li className="fc-row fc-note">and {hidden} more</li> : null}
        </ul>
      ) : null}
      {ahead.length > 0 ? <p className="fc-note">{ahead.join(' ')}</p> : null}
      {coach ? (
        <p className="fc-coach">
          <b>First run:</b> {coach}
        </p>
      ) : null}
    </>
  );
};
