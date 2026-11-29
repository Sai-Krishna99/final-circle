import { LAST_ROUND } from '../shared/engine/config';
import { cellLabel, type Cell } from '../shared/engine/grid';
import type { RunOutcome, SeatName } from '../shared/protocol';
import type { BoardView, RoundView } from '../shared/view';

/** Every sentence the screen shows about a match. Pure, so it is tested without a browser. */

const ROUND_LABELS = ['Landing', 'Move 1', 'Move 2', 'Move 3', 'Last square'];

export function roundLabel(round: number): string {
  return ROUND_LABELS[round] ?? `Round ${round}`;
}

export function ordinal(n: number): string {
  const tail = n % 100;
  if (tail >= 11 && tail <= 13) return `${n}th`;
  return `${n}${['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
}

const others = (count: number): string => `${count} other${count === 1 ? '' : 's'}`;
const nameOf = (seats: readonly SeatName[], seat: number): string => seats[seat]?.name ?? 'someone';

export function actionLabel(board: BoardView, selected: Cell | null): string {
  if (board.round === LAST_ROUND) return 'Go to the last square';
  if (selected === null) return board.round === 0 ? 'Tap a square to land' : 'Tap a square to move';
  if (board.round === 0) return `Land on ${cellLabel(selected)}`;
  return `${selected === board.you.position ? 'Stay on' : 'Move to'} ${cellLabel(selected)}`;
}

export interface RoundLine {
  tone: 'good' | 'bad' | 'plain';
  text: string;
}

/** What happened to the player this round, in one or two sentences. Null if they were already out. */
export function describeRound(view: RoundView, seats: readonly SeatName[]): RoundLine | null {
  const me = view.roster.find(entry => entry.seat === 0);
  if (view.cell === null || !me) return null;
  const last = view.round === LAST_ROUND;
  const at = last ? 'The last square' : cellLabel(view.cell);
  const rivals = view.roster.filter(entry => entry.seat !== 0);

  if (rivals.length === 0) {
    return me.gained > 0
      ? { tone: 'good', text: `${at}: nobody else here. You pick up ${me.gained} gear.` }
      : { tone: 'plain', text: `${at}: nobody else here, and nothing to pick up.` };
  }

  const most = Math.max(...view.roster.map(entry => entry.gearBefore));
  const strongest = view.roster.filter(entry => entry.gearBefore === most);

  if (me.gearBefore === most && strongest.length === 1) {
    const next = Math.max(...rivals.map(entry => entry.gearBefore));
    const prize = last ? 'You win the match.' : me.gained > 0 ? `You take the ${me.gained} gear.` : 'Nothing to take here.';
    return { tone: 'good', text: `${at}: you had the most gear (${me.gearBefore} vs ${next}). ${prize}` };
  }

  if (me.gearBefore === most) {
    const tied = `${at}: tied on ${me.gearBefore} gear with ${others(strongest.length - 1)}.`;
    if (last) return { tone: 'plain', text: `${tied} Hearts decide who is ahead.` };
    return me.gained > 0
      ? { tone: 'good', text: `${tied} You split the gear: +${me.gained} each.` }
      : { tone: 'plain', text: `${tied} Nothing to split, and nobody is hurt.` };
  }

  const stronger = strongest.length === 1 ? nameOf(seats, (strongest[0] as (typeof strongest)[number]).seat) : `${strongest.length} players`;
  return { tone: 'bad', text: `${at}: ${stronger} had ${most} gear to your ${me.gearBefore}. You lose a heart.${me.out ? ' You are out.' : ''}` };
}

/** Who got each crate that landed this round. Null when there is nothing to tell the player. */
export function crateLine(view: RoundView, seats: readonly SeatName[]): string | null {
  const lines = view.crates
    .filter(crate => !crate.takers.includes(0))
    .map(crate => {
      const where = cellLabel(crate.cell);
      if (crate.takers.length === 1) return `Crate: ${nameOf(seats, crate.takers[0] as number)} took it at ${where}.`;
      if (crate.takers.length > 1) return `Crate: ${crate.takers.length} players split it at ${where}.`;
      return `Crate: nobody reached ${where}. It is still there.`;
    });
  return lines.length > 0 ? lines.join(' ') : null;
}

export function outcomeLine(outcome: RunOutcome, seats: readonly SeatName[]): string {
  const rivals = outcome.winners.filter(seat => seat !== 0);
  const first = rivals.length > 0 ? nameOf(seats, rivals[0] as number) : 'Nobody';
  if (outcome.place === 1) {
    if (!outcome.shared) return `You won with ${outcome.gear} gear.`;
    const company = rivals.length > 1 ? `${first} and ${others(rivals.length - 1)}` : first;
    return `Joint 1st with ${company} on ${outcome.gear} gear.`;
  }
  const place = `${outcome.shared ? 'Joint ' : ''}${ordinal(outcome.place)} of ${outcome.players} with ${outcome.gear} gear.`;
  const winner = rivals.length > 1 ? `${first} and ${others(rivals.length - 1)} shared the win.` : `${first} won.`;
  return `${place} ${winner}`;
}
