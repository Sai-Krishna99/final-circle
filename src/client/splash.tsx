import './index.css';

import { requestExpandedMode } from '@devvit/web/client';
import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { StartCard } from '../shared/protocol';
import { TWIST_INFO } from '../shared/twists';
import { getCard } from './api';
import { ordinal } from './copy';

function buttonLabel(card: StartCard): string {
  if (!card.loggedIn) return 'Log in to play';
  if (card.yours) return 'See your result';
  return card.inProgress ? 'Resume your run' : 'Play today\'s island';
}

export const Splash = () => {
  const [card, setCard] = useState<StartCard | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getCard()
      .then(setCard)
      .catch((failure: unknown) => setError(failure instanceof Error ? failure.message : 'The island could not be loaded.'));
  }, []);

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-3 bg-white p-4 text-center text-slate-900 dark:bg-slate-900 dark:text-slate-100">
      <div>
        <div className="text-[11px] uppercase tracking-widest text-slate-500">{card ? `Final Circle #${card.island.number}` : 'Final Circle'}</div>
        <h1 className="text-3xl font-bold leading-tight">{card ? card.island.name : error ? 'Unavailable' : 'Loading...'}</h1>
        {card ? (
          <p className="text-sm text-slate-600 dark:text-slate-400">
            {TWIST_INFO[card.island.twist].label}. {TWIST_INFO[card.island.twist].blurb}
          </p>
        ) : null}
        {error ? <p className="text-sm text-red-700 dark:text-red-400">{error}</p> : null}
      </div>
      {card ? (
        <>
          <p className="text-sm">
            24 players, one shrinking island, four taps.
            <br />
            {card.played === 0 ? 'Nobody has played today. Be the first.' : `${card.played} played today.`}
            {card.yesterday ? ` Yesterday: ${card.yesterday.username} won with ${card.yesterday.gear} gear.` : ''}
          </p>
          {card.yours ? (
            <p className="text-sm font-semibold">
              You finished {card.yours.shared ? 'joint ' : ''}
              {ordinal(card.yours.place)} with {card.yours.gear} gear.
            </p>
          ) : null}
          <button
            type="button"
            disabled={!card.loggedIn}
            onClick={(event) => requestExpandedMode(event.nativeEvent, 'game')}
            className="rounded bg-orange-600 px-5 py-2 font-semibold text-white disabled:opacity-40"
          >
            {buttonLabel(card)}
          </button>
          {card.streak > 1 ? <p className="text-[12px] text-slate-500">Your streak: {card.streak} days.</p> : null}
        </>
      ) : null}
    </main>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Splash />
  </StrictMode>
);
