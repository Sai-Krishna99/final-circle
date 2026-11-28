import type { Cell } from '../../shared/engine/grid';
import type { BoardView } from '../../shared/view';
import type { GameService, RunSnapshot, Session } from './service';

export const DAY1 = '2026-12-01';
export const DAY2 = '2026-12-02';
export const DAY4 = '2026-12-04';

/** A time on the given island's day, `hour` hours after it opens. */
export function during(islandId: string, hour = 12): number {
  return Date.parse(`${islandId}T00:00:00Z`) + hour * 3_600_000;
}

export function session(name: string, now: number = during(DAY1)): Session {
  return { userId: `t2_${name}`, username: name, now };
}

export type Chooser = (board: BoardView) => Cell;

export const firstLegal: Chooser = board => board.legal[0] as Cell;

/** Goes for the most gear it can see and stays off squares holding someone stronger. */
export const greedy: Chooser = board => {
  const worth = (cell: Cell): number => {
    const square = board.squares[cell]!;
    const crate = board.crates.filter(c => c.round === board.round && c.cell === cell).reduce((sum, c) => sum + c.gear, 0);
    const danger = (square.strongestOther ?? -1) > board.you.gear ? 100 : 0;
    return square.ground + crate - danger;
  };
  return [...board.legal].sort((a, b) => worth(b) - worth(a) || a - b)[0] as Cell;
};

/** Walks onto the strongest opponent it can reach. */
export const reckless: Chooser = board =>
  [...board.legal].sort((a, b) => (board.squares[b]!.strongestOther ?? -1) - (board.squares[a]!.strongestOther ?? -1) || a - b)[0] as Cell;

/** Opens a run and plays it to the end. */
export async function playOut(service: GameService, who: Session, islandId: string, choose: Chooser = firstLegal, practice = false): Promise<RunSnapshot> {
  let snapshot = await service.open(who, islandId, practice);
  while (!snapshot.outcome) snapshot = await service.move(who, islandId, snapshot.board.round, choose(snapshot.board), practice);
  return snapshot;
}
