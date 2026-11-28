import { ROUNDS } from './engine/config';
import type { Cell } from './engine/grid';
import type { Crate } from './engine/island';
import { isStanding, legalMoves, type MatchState, type RoundResult } from './engine/match';

/** What one player may know about a square. */
export interface SquareView {
  cell: Cell;
  ground: number;
  /** Standing players on the square, the viewer included. */
  players: number;
  /** Most gear held by anyone else there. Null when nobody else is there, or under fog. */
  strongestOther: number | null;
}

/** Everything one player may see before choosing a move. Safe to send to that player. */
export interface BoardView {
  /** The next round to play, 0-5. */
  round: number;
  finished: boolean;
  lastSquare: Cell;
  /** Furthest allowed distance from the last square this round. 0 once finished. */
  zone: number;
  squares: SquareView[];
  /** Only crates landing this round or the next. */
  crates: Crate[];
  you: { position: Cell; gear: number; hearts: number; standing: boolean };
  legal: Cell[];
  standing: number;
  players: number;
  fog: boolean;
}

export function boardView(state: MatchState, player: number): BoardView {
  const finished = state.round >= ROUNDS;
  const squares: SquareView[] = state.ground.map((ground, cell) => ({ cell, ground, players: 0, strongestOther: null }));
  let standing = 0;

  state.position.forEach((cell, other) => {
    if (!isStanding(state, other)) return;
    standing++;
    const square = squares[cell];
    if (!square) return;
    square.players++;
    if (other !== player && !state.config.fog) {
      square.strongestOther = Math.max(square.strongestOther ?? 0, state.gear[other] as number);
    }
  });

  return {
    round: state.round,
    finished,
    lastSquare: state.island.lastSquare,
    zone: finished ? 0 : (state.config.zone[state.round] as number),
    squares,
    crates: state.island.crates.filter(crate => crate.round === state.round || crate.round === state.round + 1),
    you: {
      position: state.position[player] as Cell,
      gear: state.gear[player] as number,
      hearts: state.hearts[player] as number,
      standing: isStanding(state, player),
    },
    legal: legalMoves(state, player),
    standing,
    players: state.config.players,
    fog: state.config.fog,
  };
}

export interface RosterEntry {
  seat: number;
  gearBefore: number;
  gained: number;
  hurt: boolean;
  /** True when this round took the player's last heart. */
  out: boolean;
}

export interface CrateNews {
  cell: Cell;
  gear: number;
  /** Seats that took gear from the crate's square this round. */
  takers: number[];
  /** How many players were on the crate's square. */
  contenders: number;
}

/** What one player may see of a resolved round: their own square in full, and where the crates went. */
export interface RoundView {
  round: number;
  /** The player's square, or null if they were already out. */
  cell: Cell | null;
  prize: number;
  /** Everyone on the player's square: most gear first, the player ahead of others level with them, then by seat. */
  roster: RosterEntry[];
  crates: CrateNews[];
}

export function roundView(result: RoundResult, player: number): RoundView {
  const square = result.squares.find(candidate => candidate.players.includes(player));
  const roster: RosterEntry[] = (square?.players ?? []).map((seat, index) => ({
    seat,
    gearBefore: square!.gearBefore[index] as number,
    gained: square!.takers.includes(seat) ? square!.share : 0,
    hurt: square!.hurt.includes(seat),
    out: result.state.outRound[seat] === result.round,
  }));
  roster.sort((a, b) => b.gearBefore - a.gearBefore || Number(b.seat === player) - Number(a.seat === player) || a.seat - b.seat);

  const crates: CrateNews[] = result.state.island.crates
    .filter(crate => crate.round === result.round)
    .map(crate => {
      const landedOn = result.squares.find(candidate => candidate.cell === crate.cell);
      return { cell: crate.cell, gear: crate.gear, takers: landedOn?.takers ?? [], contenders: landedOn?.players.length ?? 0 };
    });

  return { round: result.round, cell: square?.cell ?? null, prize: square?.prize ?? 0, roster, crates };
}
