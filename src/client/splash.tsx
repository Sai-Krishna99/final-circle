import './index.css';

import { navigateTo, requestExpandedMode } from '@devvit/web/client';
import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { StartCard } from '../shared/protocol';
import { getCard } from './api';
import { StartCardView } from './components/StartCardView';

export const Splash = () => {
  const [card, setCard] = useState<StartCard | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getCard()
      .then(setCard)
      .catch((failure: unknown) => setError(failure instanceof Error ? failure.message : 'The island could not be loaded.'));
  }, []);

  return <StartCardView card={card} error={error} onPlay={(event) => requestExpandedMode(event.nativeEvent, 'game')} onToday={navigateTo} />;
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Splash />
  </StrictMode>
);
