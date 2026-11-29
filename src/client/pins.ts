import { CELL_COUNT, distance, type Cell } from '../shared/engine/grid';
import type { BoardView } from '../shared/view';
import { othersAt } from './boardModel';

/**
 * One anonymous opponent on the map. The server only says how many players stand on each square,
 * so pins carry no identity: an id exists only so a pin can slide from one square to the next.
 */
export interface Pin {
  id: number;
  cell: Cell;
  /** Went out this round. Drawn fading on its old square, then dropped. */
  gone: boolean;
}

/** Other standing players per square. */
export function othersOn(board: BoardView): number[] {
  return Array.from({ length: CELL_COUNT }, (_, cell) => othersAt(board, cell));
}

/**
 * Moves the pins to match a new board. Each pin goes to a square at most one step away wherever
 * such a pairing exists, which is always the case from one round to the next.
 */
export function nextPins(previous: Pin[], board: BoardView): Pin[] {
  const alive = previous.filter(pin => !pin.gone);
  const targets = othersOn(board).flatMap((count, cell) => new Array<Cell>(count).fill(cell));
  const pinOf = new Array<number>(targets.length).fill(-1);
  const targetOf = new Array<number>(alive.length).fill(-1);

  // Nearest squares first, so a pin that can stay put does.
  const reach = alive.map(pin =>
    targets
      .map((cell, slot) => ({ slot, far: distance(pin.cell, cell) }))
      .filter(option => option.far <= 1)
      .sort((a, b) => a.far - b.far || a.slot - b.slot)
      .map(option => option.slot),
  );
  const place = (pin: number, seen: Set<number>): boolean => {
    for (const slot of reach[pin] as number[]) {
      if (seen.has(slot)) continue;
      seen.add(slot);
      const holder = pinOf[slot] as number;
      if (holder === -1 || place(holder, seen)) {
        pinOf[slot] = pin;
        targetOf[pin] = slot;
        return true;
      }
    }
    return false;
  };
  alive.forEach((_, pin) => place(pin, new Set()));

  // After a jump of several rounds there may be no one-step pairing. Send the nearest spare pin.
  targets.forEach((cell, slot) => {
    if (pinOf[slot] !== -1) return;
    const spare = alive
      .map((pin, index) => ({ index, far: distance(pin.cell, cell) }))
      .filter(option => targetOf[option.index] === -1)
      .sort((a, b) => a.far - b.far || a.index - b.index)[0];
    if (!spare) return;
    pinOf[slot] = spare.index;
    targetOf[spare.index] = slot;
  });

  let nextId = previous.reduce((highest, pin) => Math.max(highest, pin.id), -1) + 1;
  const moved = alive.map((pin, index): Pin => {
    const slot = targetOf[index] as number;
    return slot === -1 ? { ...pin, gone: true } : { id: pin.id, cell: targets[slot] as Cell, gone: false };
  });
  const arrived = targets.filter((_, slot) => pinOf[slot] === -1).map((cell): Pin => ({ id: nextId++, cell, gone: false }));
  return [...moved, ...arrived].sort((a, b) => a.id - b.id);
}

/** Where a pin sits inside its square, in pixels from the square's centre, so a crowd reads as a crowd. */
export function pinSpot(index: number, count: number, besideYou: boolean): { dx: number; dy: number } {
  if (besideYou) {
    const columns = count <= 2 ? 1 : 2;
    const rows = Math.ceil(count / columns);
    return { dx: 12 + (index % columns) * 10, dy: (Math.floor(index / columns) - (rows - 1) / 2) * 11 + 2 };
  }
  if (count === 1) return { dx: 0, dy: 0 };
  if (count === 2) return { dx: index === 0 ? -7 : 7, dy: 0 };
  if (count === 3) return [{ dx: -8, dy: 4 }, { dx: 8, dy: 4 }, { dx: 0, dy: -7 }][index] ?? { dx: 0, dy: 0 };
  const rows = Math.ceil(count / 3);
  return { dx: ((index % 3) - 1) * 10, dy: (Math.floor(index / 3) - (rows - 1) / 2) * 10 };
}
