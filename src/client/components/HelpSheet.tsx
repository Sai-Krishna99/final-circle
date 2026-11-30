import { useEffect, useRef, useState } from 'react';
import type { IslandSummary } from '../../shared/protocol';
import { howItWorks } from '../copy';
import { PRIVACY, TERMS } from '../legal';

type HelpSheetProps = {
  island: IslandSummary;
  onClose: () => void;
  /** Opens a message to the subreddit's moderators. Null where the subreddit is not known. */
  onReport: (() => void) | null;
};

type Page = 'rules' | 'privacy' | 'terms';
const HEADING: Record<Page, string> = {
  rules: 'How it works',
  privacy: 'Privacy',
  terms: 'Terms',
};

/**
 * The rules on one sheet, laid over the game, with the game's privacy policy and terms behind two
 * links. Opened by choice and closed with its button or Escape.
 */
export const HelpSheet = ({ island, onClose, onReport }: HelpSheetProps) => {
  const [page, setPage] = useState<Page>('rules');
  const heading = useRef<HTMLHeadingElement>(null);

  // The link that changed the page is gone once it has, so focus moves to the new page's heading.
  const show = (next: Page): void => {
    setPage(next);
    heading.current?.focus();
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const entries =
    page === 'rules'
      ? howItWorks(island)
      : page === 'privacy'
        ? PRIVACY
        : TERMS;

  return (
    <section
      className="fc-help"
      role="dialog"
      aria-modal="true"
      aria-labelledby="fc-help-title"
    >
      <header className="fc-head">
        <h2 id="fc-help-title" className="fc-name" ref={heading} tabIndex={-1}>
          {HEADING[page]}
        </h2>
        {/* The sheet was asked for, so focus belongs on the way out of it. */}
        <button type="button" className="fc-btn2" autoFocus onClick={onClose}>
          Close
        </button>
      </header>
      <dl className="fc-rules">
        {entries.map((entry) => (
          <div key={entry.title}>
            <dt className="fc-cap">{entry.title}</dt>
            <dd className="fc-line">{entry.text}</dd>
          </div>
        ))}
      </dl>
      <footer className="fc-help-foot">
        {page === 'rules' ? (
          <>
            <button
              type="button"
              className="fc-link"
              onClick={() => show('privacy')}
            >
              Privacy
            </button>
            <button
              type="button"
              className="fc-link"
              onClick={() => show('terms')}
            >
              Terms
            </button>
            {onReport ? (
              <button type="button" className="fc-link" onClick={onReport}>
                Report a problem
              </button>
            ) : null}
          </>
        ) : (
          <button
            type="button"
            className="fc-link"
            onClick={() => show('rules')}
          >
            Back to the rules
          </button>
        )}
      </footer>
    </section>
  );
};
