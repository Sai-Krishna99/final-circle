import { DEFAULT_CONFIG, type GameConfig } from './config';
import { CELL_COUNT, type Cell } from './grid';
import type { Crate, Island } from './island';

/** A hand-built island for tests: no gear except on the squares given, last square in the middle. */
export function flatIsland(ground: Record<number, number> = {}, crates: Crate[] = [], lastSquare: Cell = 24): Island {
  const squares = new Array<number>(CELL_COUNT).fill(0);
  for (const [cell, gear] of Object.entries(ground)) squares[Number(cell)] = gear;
  return { seed: 0, crateSeed: 0, lastSquare, ground: squares, crates };
}

/** The default numbers with a different player count, for small test matches. */
export function smallConfig(players: number, overrides: Partial<GameConfig> = {}): GameConfig {
  return { ...DEFAULT_CONFIG, players, ...overrides };
}
