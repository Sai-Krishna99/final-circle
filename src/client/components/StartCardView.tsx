import type { MouseEvent } from 'react';
import type { StartCard } from '../../shared/protocol';
import { TWIST_INFO } from '../../shared/twists';
import { ordinal, playLabel } from '../copy';
import { IslandMap } from './IslandMap';
import { TrigPoint } from './icons';

type StartCardViewProps = {
  /** Null while loading, or when the island could not be loaded. */
  card: StartCard | null;
  error: string | null;
  onPlay: (event: MouseEvent<HTMLButtonElement>) => void;
};

/** What the post shows in the feed: the island as a map sheet, and one button. */
export const StartCardView = ({ card, error, onPlay }: StartCardViewProps) => (
  <main className="fc-start">
    <header className="fc-head">
      <span className="fc-mark">
        <TrigPoint />
        Final Circle
      </span>
      <span className="fc-cap">A new island every day</span>
    </header>

    <div className="fc-sheet">
      <div className="fc-hero">
        <IslandMap seed={card?.island.id ?? 'final-circle'} summit={null}>
          <span className="fc-summit" style={{ left: '62%', top: '42%' }}>
            <TrigPoint />
          </span>
        </IslandMap>
        <div className="fc-plate">
          <span className="fc-cap">{card ? `Island ${card.island.number}` : 'Final Circle'}</span>
          <h1 className="fc-name">{card ? card.island.name : error ? 'Unavailable' : 'Loading…'}</h1>
        </div>
      </div>

      <div className="fc-brief">
        {error ? <p className="fc-error">{error}</p> : null}
        {card ? (
          <>
            <div>
              <span className="fc-cap">Twist · {TWIST_INFO[card.island.twist].label}</span>
              <p className="fc-line">{TWIST_INFO[card.island.twist].blurb}</p>
            </div>
            <div className="fc-facts">
              <div className="fc-fact">
                <span className="fc-num">{card.played === 0 ? 'Nobody yet' : card.played}</span>
                <span className="fc-small">{card.played === 0 ? 'Be the first to land' : card.played === 1 ? 'redditor has landed' : 'redditors have landed'}</span>
              </div>
              {card.yesterday ? (
                <div className="fc-fact">
                  <span className="fc-num">{card.yesterday.username}</span>
                  <span className="fc-small">won the island before with {card.yesterday.gear} gear</span>
                </div>
              ) : null}
              {card.streak > 1 ? (
                <div className="fc-fact">
                  <span className="fc-num">{card.streak} days</span>
                  <span className="fc-small">your streak</span>
                </div>
              ) : null}
            </div>
            {card.yours ? (
              <p className="fc-line">
                <b>
                  You finished {card.yours.shared ? 'joint ' : ''}
                  {ordinal(card.yours.place)} with {card.yours.gear} gear.
                </b>
              </p>
            ) : null}
            <div className="fc-cta">
              <button type="button" className="fc-btn" disabled={!card.loggedIn} onClick={onPlay}>
                {playLabel(card)}
              </button>
              <span className="fc-small">Five taps, about a minute. One official run per island.</span>
            </div>
          </>
        ) : null}
      </div>
    </div>
  </main>
);
