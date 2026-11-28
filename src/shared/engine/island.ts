import type { GameConfig } from './config';
import { CELL_COUNT, cellAt, distance, type Cell } from './grid';
import { makeRng, pick, type Rng } from './rng';

export interface Crate {
  /** The round the crate lands in. */
  round: number;
  cell: Cell;
  gear: number;
}

export interface Island {
  seed: number;
  lastSquare: Cell;
  /** Gear on each square before anyone lands. */
  ground: number[];
  crates: Crate[];
}

export function inZone(island: Island, config: GameConfig, cell: Cell, round: number): boolean {
  return distance(cell, island.lastSquare) <= (config.zone[round] ?? 0);
}

function drawGroundGear(rng: Rng, weights: GameConfig['groundGearWeights']): number {
  const roll = rng();
  if (roll < weights[0]) return 0;
  return roll < weights[0] + weights[1] ? 1 : 2;
}

function crateCandidates(lastSquare: Cell, ring: number, placed: readonly Crate[], spacing: number): Cell[] {
  const taken = new Set(placed.map(crate => crate.cell));
  const onRing: Cell[] = [];
  for (let cell = 0; cell < CELL_COUNT; cell++) {
    if (distance(cell, lastSquare) === ring && !taken.has(cell)) onRing.push(cell);
  }
  const previous = placed[placed.length - 1];
  if (!previous) return onRing;
  const spaced = onRing.filter(cell => distance(cell, previous.cell) >= spacing);
  if (spaced.length > 0) return spaced;
  const furthest = Math.max(...onRing.map(cell => distance(cell, previous.cell)));
  return onRing.filter(cell => distance(cell, previous.cell) === furthest);
}

export function makeIsland(seed: number, config: GameConfig): Island {
  const rng = makeRng(seed);
  const col = 2 + Math.floor(rng() * 3);
  const row = 2 + Math.floor(rng() * 3);
  const lastSquare = cellAt(col, row);

  const ground = Array.from({ length: CELL_COUNT }, () => drawGroundGear(rng, config.groundGearWeights));
  ground[lastSquare] = 0;

  const crates: Crate[] = [];
  config.crates.forEach((gears, index) => {
    const round = index + 1;
    for (const gear of gears) {
      const candidates = crateCandidates(lastSquare, config.zone[round] ?? 0, crates, config.crateSpacing);
      crates.push({ round, cell: pick(rng, candidates), gear });
    }
  });

  return { seed, lastSquare, ground, crates };
}
