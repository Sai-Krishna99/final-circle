import { useRef } from 'react';
import { LAST_ROUND } from '../../shared/engine/config';
import type { Cell } from '../../shared/engine/grid';
import type { RunSnapshot } from '../../shared/protocol';
import { TWIST_INFO } from '../../shared/twists';
import { actionLabel } from '../copy';
import { useBoardMotion } from '../motion';
import { Board } from './Board';
import { HelpSheet } from './HelpSheet';
import { MoveCard } from './MoveCard';
import { Tracker } from './Tracker';
import { Heart, Speaker } from './icons';

type GameScreenProps = {
  snapshot: RunSnapshot;
  selected: Cell | null;
  busy: boolean;
  error: string | null;
  /** The "How it works" sheet is open. */
  help: boolean;
  /** Sound is on. It is off until the player turns it on. */
  sound: boolean;
  onSelect: (cell: Cell) => void;
  onConfirm: (cell: Cell) => void;
  onHelp: (open: boolean) => void;
  /** Opens a message to the subreddit's moderators, from the help sheet. Null where the subreddit is not known. */
  onReport: (() => void) | null;
  onSound: (on: boolean) => void;
};

/** One move of a run: the map, what is known, and the single action that plays the round. */
export const GameScreen = ({
  snapshot,
  selected,
  busy,
  error,
  help,
  sound,
  onSelect,
  onConfirm,
  onHelp,
  onSound,
  onReport,
}: GameScreenProps) => {
  const { board, island, rounds } = snapshot;
  const motion = useBoardMotion(board);
  const helpButton = useRef<HTMLButtonElement>(null);
  const target = board.round === LAST_ROUND ? board.lastSquare : selected;
  const lastRound = rounds.at(-1);
  const mine = lastRound?.roster.find((entry) => entry.seat === 0);
  const fullHearts = Math.max(island.hearts, board.you.hearts);

  return (
    <main className={snapshot.coach ? 'fc-game coached' : 'fc-game'}>
      {/* Everything under the help sheet is out of reach while it is open. */}
      <div className="fc-under" inert={help}>
        <header className="fc-head">
          <div className="fc-title">
            <span className="fc-cap">
              Island {island.number} · {TWIST_INFO[island.twist].label}
              {snapshot.practice ? ' · Practice' : ''}
            </span>
            <h1 className="fc-name">{island.name}</h1>
          </div>
          <div className="fc-stats">
            <div className="fc-stat">
              <span className="fc-stat-value">
                {motion.live && mine && mine.gained > 0 ? (
                  <span key={board.round} className="fc-gain">
                    +{mine.gained}
                  </span>
                ) : null}
                <span className="fc-gear-mark" />
                <span className="fc-num">{board.you.gear}</span>
              </span>
              <span className="fc-cap">Gear</span>
            </div>
            <div className="fc-stat">
              <span
                className="fc-stat-value"
                role="img"
                aria-label={`${board.you.hearts} of ${fullHearts} hearts left`}
              >
                {Array.from({ length: fullHearts }, (_, index) => (
                  <Heart key={index} lost={index >= board.you.hearts} />
                ))}
              </span>
              <span className="fc-cap">Hearts</span>
            </div>
            <div className="fc-stat">
              <span className="fc-stat-value fc-num">
                {board.standing}/{board.players}
              </span>
              <span className="fc-cap">Standing</span>
            </div>
          </div>
        </header>
        <Tracker round={board.round} />
        <Board
          board={board}
          seed={island.id}
          selected={target}
          motion={motion}
          clash={(lastRound?.roster.length ?? 0) > 1}
          onSelect={onSelect}
        />
        <div className="fc-key" aria-hidden="true">
          <span>
            <i
              style={{
                width: 8,
                height: 8,
                borderRadius: '50%',
                background: 'var(--ink)',
              }}
            />
            players
          </span>
          {board.fog ? null : (
            <span>
              <b>▲6</b>strongest there
            </span>
          )}
          <span>
            <i
              style={{
                width: 5,
                height: 5,
                borderRadius: '50%',
                background: 'var(--amber)',
                border: '1px solid var(--amber-ink)',
              }}
            />
            gear on the ground
          </span>
          <span>
            <i
              style={{
                width: 12,
                height: 10,
                background:
                  'repeating-linear-gradient(135deg, var(--storm) 0 1.2px, transparent 1.2px 4px), var(--storm-wash)',
              }}
            />
            storm
          </span>
        </div>
        {error ? <p className="fc-error">{error}</p> : null}
        <MoveCard
          snapshot={snapshot}
          selected={board.round === LAST_ROUND ? null : selected}
        />
        <div className="fc-actions">
          <button
            ref={helpButton}
            type="button"
            className="fc-tool"
            aria-label="How it works"
            aria-expanded={help}
            onClick={() => onHelp(true)}
          >
            ?
          </button>
          <button
            type="button"
            className="fc-btn"
            disabled={busy || target === null}
            onClick={() => {
              if (target !== null) onConfirm(target);
            }}
          >
            {busy ? 'Working…' : actionLabel(board, target)}
          </button>
          <button
            type="button"
            className="fc-tool"
            aria-label="Sound"
            aria-pressed={sound}
            onClick={() => onSound(!sound)}
          >
            <Speaker on={sound} />
          </button>
        </div>
      </div>
      {help ? (
        <HelpSheet
          island={island}
          onReport={onReport}
          onClose={() => {
            onHelp(false);
            // Back to where the sheet was opened from, for keyboard and screen-reader users.
            helpButton.current?.focus();
          }}
        />
      ) : null}
    </main>
  );
};
