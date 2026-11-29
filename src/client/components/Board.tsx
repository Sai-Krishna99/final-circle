import type { CSSProperties } from 'react';
import { type Cell } from '../../shared/engine/grid';
import type { BoardView } from '../../shared/view';
import { bearing, cellModels, centre } from '../boardModel';
import type { BoardMotion } from '../motion';
import { pinSpot } from '../pins';
import { IslandMap } from './IslandMap';
import { Parachute, TrigPoint } from './icons';

type BoardProps = {
  board: BoardView;
  seed: string;
  selected: Cell | null;
  motion: BoardMotion;
  /** The player shared their square in the round just played. */
  clash: boolean;
  onSelect: (cell: Cell) => void;
};

const COLUMNS = 'ABCDEFG'.split('');
const ROWS = '1234567'.split('');

/** A point on the map: a square's centre, nudged by a few design pixels. */
const spot = (cell: Cell, dx = 0, dy = 0): CSSProperties => {
  const middle = centre(cell);
  return { left: `calc(${middle.x}% + var(--u) * ${dx})`, top: `calc(${middle.y}% + var(--u) * ${dy})` };
};

/** The island with everything the player may see on it, and the squares they may choose. */
export const Board = ({ board, seed, selected, motion, clash, onSelect }: BoardProps) => {
  const cells = cellModels(board, selected, motion.previousZone);
  const landed = board.you.position >= 0;
  const here: Cell | null = landed ? board.you.position : selected;
  const line = landed && selected !== null ? bearing(board.you.position, selected) : null;
  const crowd = new Map<Cell, number>();
  for (const pin of motion.pins) crowd.set(pin.cell, (crowd.get(pin.cell) ?? 0) + 1);
  const seen = new Map<Cell, number>();
  const shared = here !== null && landed && (crowd.get(here) ?? 0) > 0;

  return (
    <div className="fc-board">
      <span />
      <div className="fc-axis-x" aria-hidden="true">
        {COLUMNS.map((letter) => (
          <span key={letter}>{letter}</span>
        ))}
      </div>
      <div className="fc-axis-y" aria-hidden="true">
        {ROWS.map((number) => (
          <span key={number}>{number}</span>
        ))}
      </div>
      <IslandMap seed={seed} summit={board.lastSquare} live={motion.live} {...(board.round === 0 ? { state: 'landing' } : {})}>
        {cells.map((cell) => (
          <button
            key={cell.cell}
            type="button"
            disabled={!cell.legal}
            aria-label={`${cell.label}${cell.legal ? ', you can go here' : cell.storm ? ', in the storm' : ''}`}
            aria-pressed={cell.selected}
            onClick={() => onSelect(cell.cell)}
            className={`fc-cell${cell.legal ? ' legal' : ''}${cell.selected ? ' selected' : ''}`}
            style={{ left: `${cell.x}%`, top: `${cell.y}%` }}
          >
            {cell.storm ? <span className={cell.stormNew ? 'fc-hatch new' : 'fc-hatch'} /> : null}
            {cell.last ? <TrigPoint className="fc-trig" /> : null}
            {cell.ground > 0 ? <span className={cell.storm ? 'fc-ground lost' : 'fc-ground'}>{cell.ground}</span> : null}
            {cell.crateNow !== null ? (
              <span className="fc-crate">
                <Parachute />+{cell.crateNow}
              </span>
            ) : cell.crateNext !== null ? (
              <span className="fc-crate next">
                <Parachute />+{cell.crateNext}
              </span>
            ) : null}
            {cell.others > 0 && cell.strongest !== null ? <span className={cell.stronger ? 'fc-max hot' : 'fc-max'}>▲{cell.strongest}</span> : null}
          </button>
        ))}
        <div className="fc-layer">
          {line ? <span className="fc-bearing" style={{ ...spot(board.you.position), width: `${line.length}%`, transform: `rotate(${line.angle}deg)` }} /> : null}
          {motion.pins.map((pin) => {
            const index = seen.get(pin.cell) ?? 0;
            seen.set(pin.cell, index + 1);
            const place = pinSpot(index, crowd.get(pin.cell) ?? 1, landed && pin.cell === board.you.position);
            return <span key={pin.id} className={pin.gone ? 'fc-pin gone' : 'fc-pin'} style={spot(pin.cell, place.dx, place.dy + 2)} />;
          })}
          {clash && motion.live && landed ? <span key={`clash-${board.round}`} className="fc-pulse" style={spot(board.you.position)} /> : null}
          {here !== null ? <span className={landed ? 'fc-me' : 'fc-me ghost'} style={spot(here, shared ? -9 : 0, 11)} /> : null}
        </div>
      </IslandMap>
    </div>
  );
};
