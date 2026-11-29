import type { Cell } from '../shared/engine/grid';
import { makeRng, seedFromText } from '../shared/engine/rng';
import { centre } from './boardModel';

/** One contour of the island: an ellipse, in percent of the map side. Banded rings are filled. */
export interface Ring {
  left: number;
  top: number;
  width: number;
  height: number;
  /** Rotation in degrees. */
  turn: number;
  band: 1 | 2 | 3 | null;
  /** Index contours are drawn heavier, as on a survey map. */
  index: boolean;
}

const HILL: { width: number; band: Ring['band'] }[] = [
  { width: 186, band: null },
  { width: 160, band: 1 },
  { width: 133, band: null },
  { width: 106, band: 2 },
  { width: 80, band: null },
  { width: 54, band: 3 },
  { width: 33, band: null },
  { width: 14, band: null },
];
const KNOLL: { width: number; band: Ring['band'] }[] = [
  { width: 40, band: 2 },
  { width: 24, band: null },
  { width: 10, band: null },
];

/**
 * The island's contours, drawn from its seed so each day looks different. The ground rises to the
 * last square; a smaller knoll sits on the far side of the map. Decoration only: no rule reads it.
 */
export function terrain(seed: string, summit: Cell | null): Ring[] {
  const rng = makeRng(seedFromText(`terrain:${seed}`));
  const between = (low: number, high: number): number => low + rng() * (high - low);
  const top = summit === null ? { x: 62, y: 42 } : centre(summit);
  const turn = between(-32, 12);
  const squash = between(0.76, 0.9);

  const ring = (x: number, y: number, width: number, ratio: number, angle: number, band: Ring['band']): Ring => ({
    left: x - width / 2,
    top: y - (width * ratio) / 2,
    width,
    height: width * ratio,
    turn: angle,
    band,
    index: band !== null,
  });

  const hill = HILL.map(({ width, band }) =>
    band !== null ? ring(top.x, top.y, width, squash, turn, band) : ring(top.x + between(-1.5, 1.5), top.y + between(-1.5, 1.5), width, squash, turn + between(-4, 4), null),
  );

  // The knoll goes towards the corner furthest from the last square, so it never sits on the summit.
  const corner = { x: top.x < 50 ? 86 : 14, y: top.y < 50 ? 86 : 14 };
  const reach = Math.hypot(corner.x - top.x, corner.y - top.y);
  const away = Math.min(between(42, 48), reach);
  const knollAt = { x: top.x + ((corner.x - top.x) / reach) * away + between(-2, 2), y: top.y + ((corner.y - top.y) / reach) * away + between(-2, 2) };
  const knollTurn = between(-40, 40);
  const knollSquash = between(0.7, 0.85);
  const knoll = KNOLL.map(({ width, band }) => ring(knollAt.x, knollAt.y, width, knollSquash, knollTurn, band));

  return [...hill, ...knoll];
}
