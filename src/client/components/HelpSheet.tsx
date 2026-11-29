import { useEffect } from 'react';
import type { IslandSummary } from '../../shared/protocol';
import { howItWorks } from '../copy';

type HelpSheetProps = {
  island: IslandSummary;
  onClose: () => void;
};

/** The rules on one sheet, laid over the game. Opened by choice and closed with its button or Escape. */
export const HelpSheet = ({ island, onClose }: HelpSheetProps) => {
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <section className="fc-help" role="dialog" aria-modal="true" aria-labelledby="fc-help-title">
      <header className="fc-head">
        <h2 id="fc-help-title" className="fc-name">
          How it works
        </h2>
        {/* The sheet was asked for, so focus belongs on the way out of it. */}
        <button type="button" className="fc-btn2" autoFocus onClick={onClose}>
          Close
        </button>
      </header>
      <dl className="fc-rules">
        {howItWorks(island).map((entry) => (
          <div key={entry.title}>
            <dt className="fc-cap">{entry.title}</dt>
            <dd className="fc-line">{entry.text}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
};
