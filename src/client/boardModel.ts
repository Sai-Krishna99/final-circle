import { SIZE, cellLabel, colOf, distance, rowOf, type Cell } from '../shared/engine/grid';
import type { BoardView } from '../shared/view';

/** One square's share of the map side, in percent. Every position the map draws is in these units. */
const STEP = 100 / SIZE;

/** Everything the map draws on one square. */
export interface CellModel {
  cell: Cell;
  label: string;
  /** The square's top-left corner. */
  x: number;
  y: number;
  storm: boolean;
  /** The storm reached this square with the round just played. */
  stormNew: boolean;
  legal: boolean;
  selected: boolean;
  last: boolean;
  ground: number;
  crateNow: number | null;
  crateNext: number | null;
  /** Standing players here, not counting the viewer. */
  others: number;
  strongest: number | null;
  stronger: boolean;
}

export function centre(cell: Cell): { x: number; y: number } {
  return { x: (colOf(cell) + 0.5) * STEP, y: (rowOf(cell) + 0.5) * STEP };
}

/** How many other standing players are on a square. */
export function othersAt(board: BoardView, cell: Cell): number {
  const here = board.squares[cell]?.players ?? 0;
  return here - (board.you.standing && board.you.position === cell ? 1 : 0);
}

export function cellModels(board: BoardView, selected: Cell | null, previousZone: number | null): CellModel[] {
  const legal = new Set(board.legal);
  const crateGear = (cell: Cell, round: number): number | null => {
    const landing = board.crates.filter(crate => crate.cell === cell && crate.round === round);
    return landing.length > 0 ? landing.reduce((sum, crate) => sum + crate.gear, 0) : null;
  };
  return board.squares.map(square => {
    const { cell } = square;
    const far = distance(cell, board.lastSquare);
    const storm = far > board.zone;
    return {
      cell,
      label: cellLabel(cell),
      x: colOf(cell) * STEP,
      y: rowOf(cell) * STEP,
      storm,
      stormNew: storm && previousZone !== null && far <= previousZone,
      legal: legal.has(cell),
      selected: selected === cell,
      last: cell === board.lastSquare,
      ground: square.ground,
      crateNow: crateGear(cell, board.round),
      crateNext: crateGear(cell, board.round + 1),
      others: othersAt(board, cell),
      strongest: square.strongestOther,
      stronger: square.strongestOther !== null && square.strongestOther > board.you.gear,
    };
  });
}

/** The line from one square's centre to another's: its length in map percent and its angle in degrees. */
export function bearing(from: Cell, to: Cell): { length: number; angle: number } | null {
  if (from === to) return null;
  const dx = (colOf(to) - colOf(from)) * STEP;
  const dy = (rowOf(to) - rowOf(from)) * STEP;
  return { length: Math.hypot(dx, dy), angle: (Math.atan2(dy, dx) * 180) / Math.PI };
}

/**
 * Sideways nudges, in pixels, for markers drawn on a list of squares, so that markers sharing a
 * square sit next to each other instead of on top of one another.
 */
export function sideBySide(cells: readonly Cell[], spacing = 14): number[] {
  return cells.map((cell, index) => {
    const sharing = cells.flatMap((other, at) => (other === cell ? [at] : []));
    return (sharing.indexOf(index) - (sharing.length - 1) / 2) * spacing;
  });
}

/** A square in words, for a screen reader: what is on it, who is there, and whether the player can go. */
export function squareLabel(model: CellModel, board: BoardView): string {
  if (model.storm) return `${model.label}. In the storm.`;
  const parts = [model.label];
  if (model.last) parts.push('The last square');
  if (model.ground > 0) parts.push(`${model.ground} gear on the ground`);
  if (model.crateNow !== null) parts.push(`Crate of ${model.crateNow} lands this move`);
  if (model.crateNext !== null) parts.push(`Crate of ${model.crateNext} lands next move`);
  if (model.others > 0) {
    const crowd = `${model.others} player${model.others === 1 ? '' : 's'} here`;
    parts.push(board.fog || model.strongest === null ? crowd : `${crowd}, strongest has ${model.strongest} gear`);
  }
  if (model.legal) parts.push(board.round === 0 ? 'You can land here' : 'You can move here');
  return `${parts.join('. ')}.`;
}
