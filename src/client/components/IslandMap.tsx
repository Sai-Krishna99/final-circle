import type { ReactNode } from 'react';
import type { Cell } from '../../shared/engine/grid';
import { terrain } from '../terrain';

type IslandMapProps = {
  seed: string;
  summit: Cell | null;
  /** Lets the map animate what just changed. Off for a board seen for the first time. */
  live?: boolean;
  children?: ReactNode;
};

/** The island as a survey sheet: contour bands rising to the last square, under a grid. */
export const IslandMap = ({ seed, summit, live = false, children }: IslandMapProps) => (
  <div className={live ? 'fc-map live' : 'fc-map'}>
    {terrain(seed, summit).map((ring, index) => (
      <span
        key={index}
        className={`fc-ring${ring.band ? ` band${ring.band}` : ''}${ring.index ? ' index' : ''}`}
        style={{ left: `${ring.left}%`, top: `${ring.top}%`, width: `${ring.width}%`, height: `${ring.height}%`, transform: `rotate(${ring.turn}deg)` }}
      />
    ))}
    <span className="fc-grat" />
    {children}
  </div>
);
