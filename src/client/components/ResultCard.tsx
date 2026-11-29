import type { ResultsView, RunSnapshot } from '../../shared/protocol';
import { ordinal, outcomeLine } from '../copy';

type ResultCardProps = {
  snapshot: RunSnapshot;
  results: ResultsView | null;
  busy: boolean;
  onPractice: () => void;
};

/** The end of a run: where the player finished, today's leaderboard, and a way to practise. */
export const ResultCard = ({ snapshot, results, busy, onPractice }: ResultCardProps) => {
  const outcome = snapshot.outcome;
  if (!outcome) return null;
  return (
    <div className="flex flex-col gap-2">
      <div>
        <div className="text-4xl font-bold leading-none">
          {outcome.shared ? 'Joint ' : ''}
          {ordinal(outcome.place)} <span className="text-base font-medium text-slate-500">of {outcome.players}</span>
        </div>
        <p className="mt-1 text-[13px]">{outcomeLine(outcome, snapshot.seats)}</p>
        {snapshot.practice ? <p className="text-[12px] text-slate-500">Practice run. It does not count.</p> : null}
      </div>
      <button type="button" disabled={busy} onClick={onPractice} className="self-start rounded border border-slate-500 px-3 py-1 text-[13px] font-semibold disabled:opacity-40">
        {snapshot.practice ? 'Practise again' : 'Practise this island'}
      </button>
      {results ? (
        <div className="text-[12px]">
          <div className="text-[10px] uppercase tracking-wide text-slate-500">
            Today&apos;s best · {results.played} played{results.stats.streak > 1 ? ` · your streak ${results.stats.streak} days` : ''}
          </div>
          <ol className="border-t border-slate-300 dark:border-slate-700">
            {results.leaderboard.slice(0, 8).map((row, index) => (
              <li key={`${row.username}-${index}`} className="flex justify-between gap-2 border-b border-slate-300 py-[2px] dark:border-slate-700">
                <span className="min-w-0 truncate">
                  {index + 1}. {row.username}
                  {row.late ? ' (late)' : ''}
                </span>
                <span className="shrink-0 text-slate-600 dark:text-slate-400">
                  {ordinal(row.place)} · {row.gear} gear
                </span>
              </li>
            ))}
          </ol>
          {results.yours?.rank && results.yours.rank > 8 ? <p className="text-slate-500">You are {ordinal(results.yours.rank)} today.</p> : null}
        </div>
      ) : null}
    </div>
  );
};
