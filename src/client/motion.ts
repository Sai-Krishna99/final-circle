import { useState } from 'react';
import type { BoardView } from '../shared/view';
import { nextPins, type Pin } from './pins';

export interface BoardMotion {
  pins: Pin[];
  /** The zone of the board shown before this one. Null for the first board. */
  previousZone: number | null;
  /** True once a board has replaced another, so there is a change worth animating. */
  live: boolean;
}

/** Carries the pins from one board to the next so they can slide, and remembers how far the storm had come. */
export function useBoardMotion(board: BoardView): BoardMotion {
  const [held, setHeld] = useState(() => ({ board, pins: nextPins([], board), previousZone: null as number | null }));
  if (held.board === board) return { pins: held.pins, previousZone: held.previousZone, live: held.previousZone !== null };
  const next = { board, pins: nextPins(held.pins, board), previousZone: held.board.zone };
  setHeld(next);
  return { pins: next.pins, previousZone: next.previousZone, live: true };
}
