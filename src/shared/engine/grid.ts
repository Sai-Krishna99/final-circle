export const SIZE = 7;
export const CELL_COUNT = SIZE * SIZE;

/** A square on the island, numbered 0-48 left to right, then top to bottom. */
export type Cell = number;

const COLUMN_LETTERS = 'ABCDEFG';

export function colOf(cell: Cell): number {
  return cell % SIZE;
}

export function rowOf(cell: Cell): number {
  return Math.floor(cell / SIZE);
}

export function cellAt(col: number, row: number): Cell {
  return col + SIZE * row;
}

export function cellLabel(cell: Cell): string {
  return `${COLUMN_LETTERS[colOf(cell)]}${rowOf(cell) + 1}`;
}

/** Steps between two squares when a diagonal step counts as one. */
export function distance(a: Cell, b: Cell): number {
  return Math.max(Math.abs(colOf(a) - colOf(b)), Math.abs(rowOf(a) - rowOf(b)));
}

/** The square itself plus its neighbours on the board, in ascending order. */
export function reachable(cell: Cell): Cell[] {
  const cells: Cell[] = [];
  for (let row = rowOf(cell) - 1; row <= rowOf(cell) + 1; row++) {
    for (let col = colOf(cell) - 1; col <= colOf(cell) + 1; col++) {
      if (row >= 0 && row < SIZE && col >= 0 && col < SIZE) cells.push(cellAt(col, row));
    }
  }
  return cells;
}
