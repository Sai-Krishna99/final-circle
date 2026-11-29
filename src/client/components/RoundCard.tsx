import type { SeatName } from '../../shared/protocol';
import type { RoundView } from '../../shared/view';
import { crateLine, describeRound, roundLabel } from '../copy';

type RoundCardProps = {
  view: RoundView;
  seats: SeatName[];
};

const TONES = { good: 'text-emerald-700 dark:text-emerald-400', bad: 'text-red-700 dark:text-red-400', plain: '' };

/** What happened on the player's square in one round, and who else was there. */
export const RoundCard = ({ view, seats }: RoundCardProps) => {
  const line = describeRound(view, seats);
  const crates = crateLine(view, seats);
  const shown = view.roster.slice(0, 4);
  const hidden = view.roster.length - shown.length;
  return (
    <div className="rounded border border-slate-400 p-2 text-[13px] dark:border-slate-600">
      <div className="text-[10px] uppercase tracking-wide text-slate-500">{roundLabel(view.round)}</div>
      <p className={`font-medium ${line ? TONES[line.tone] : ''}`}>{line ? line.text : 'You are out. The match plays on without you.'}</p>
      {view.roster.length > 1 ? (
        <ul className="mt-1 border-t border-slate-300 dark:border-slate-700">
          {shown.map((entry) => (
            <li key={entry.seat} className="flex justify-between gap-2 border-b border-slate-300 py-[2px] dark:border-slate-700">
              <span className={`min-w-0 truncate ${entry.seat === 0 ? 'font-semibold' : ''}`}>{entry.seat === 0 ? 'You' : (seats[entry.seat]?.name ?? 'someone')}</span>
              <span className="shrink-0 text-slate-600 dark:text-slate-400">
                {entry.gearBefore} gear · {entry.out ? 'out' : entry.hurt ? '−1 heart' : entry.gained > 0 ? `+${entry.gained}` : 'held'}
              </span>
            </li>
          ))}
          {hidden > 0 ? <li className="py-[2px] text-slate-500">and {hidden} more</li> : null}
        </ul>
      ) : null}
      {crates ? <p className="mt-1 text-[12px] text-slate-600 dark:text-slate-400">{crates}</p> : null}
    </div>
  );
};
