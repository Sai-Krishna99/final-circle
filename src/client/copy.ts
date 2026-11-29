import { LAST_ROUND } from '../shared/engine/config';
import { cellLabel, distance, type Cell } from '../shared/engine/grid';
import type { BoardRow, RunOutcome, RunSnapshot, SeatName, StartCard } from '../shared/protocol';
import type { BoardView, RoundView } from '../shared/view';
import { othersAt } from './boardModel';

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

const plural = (count: number, word: string): string => `${count} ${word}${count === 1 ? '' : 's'}`;

/** What the player should know before choosing, when no square is selected. */
export function briefing(board: BoardView): string[] {
  if (board.finished) return [];
  if (board.round === LAST_ROUND) return ['Everyone still standing meets on the last square.', 'The most gear there wins.'];
  const next = board.crates.filter(crate => crate.round === board.round + 1).map(crate => `Next crate: +${crate.gear} on ${cellLabel(crate.cell)}.`);
  if (board.round === 0) return ['Pick any square to land on.', ...next, 'Everyone ends on the last square, marked with a triangle.'];
  const now = board.crates.filter(crate => crate.round === board.round).map(crate => `A +${crate.gear} crate lands on ${cellLabel(crate.cell)} this move.`);
  return [...now, ...next, `The storm closes to ${plural(board.zone, 'square')} from the last square.`];
}

/** What the player can know about a square before committing to it. */
export function squareIntel(board: BoardView, cell: Cell): { title: string; gear: string; crowd: string } {
  const square = board.squares[cell];
  const ground = square?.ground ?? 0;
  const last = cell === board.lastSquare;
  const here = board.round > 0 && board.you.standing && board.you.position === cell;
  const title = `${cellLabel(cell)}${last ? ' · the last square' : here ? ' · where you are' : ''}`;

  const crate = board.crates.filter(landing => landing.cell === cell && landing.round === board.round).reduce((sum, landing) => sum + landing.gear, 0);
  let gear = ground > 0 ? `${ground} gear on the ground.` : 'Nothing on the ground.';
  if (crate > 0) gear = `The +${crate} crate lands here this move${ground > 0 ? `, on top of ${ground} gear on the ground` : ''}.`;
  else if (last) gear = 'No gear here. This is where the island ends.';

  const others = othersAt(board, cell);
  const strongest = square?.strongestOther ?? null;
  let crowd = 'Nobody else is here right now. Others can still walk in.';
  if (board.round === 0) crowd = 'Everyone lands at the same moment, so nobody is here yet.';
  else if (others > 0 && strongest === null) crowd = `${plural(others, 'player')} ${others === 1 ? 'is' : 'are'} here now. The fog hides their gear.`;
  else if (others > 0 && strongest !== null) {
    const who = others === 1 ? `1 player is here now, with ${strongest} gear.` : `${others} players are here now, the strongest with ${strongest} gear.`;
    const mine = board.you.gear;
    const verdict = strongest > mine ? 'If they stay, you lose a heart.' : strongest === mine ? 'Level with you, so you would split.' : 'You would take the square.';
    crowd = `${who} ${verdict}`;
  }
  return { title, gear, crowd };
}

/** Who held the most gear on the player's square in a round, other than the player. */
function strongestRival(view: RoundView, seats: readonly SeatName[]): { name: string; gear: number } {
  const rivals = view.roster.filter(entry => entry.seat !== 0);
  const most = Math.max(...rivals.map(entry => entry.gearBefore));
  const top = rivals.filter(entry => entry.gearBefore === most);
  return { name: top.length === 1 ? nameOf(seats, (top[0] as (typeof top)[number]).seat) : `${top.length} players`, gear: most };
}

/** One sentence on why the run ended where it did. */
export function whyLine(snapshot: RunSnapshot): string {
  const { outcome, rounds, seats } = snapshot;
  if (!outcome) return '';
  const mine = (view: RoundView) => view.roster.find(entry => entry.seat === 0);

  const fatal = rounds.find(view => mine(view)?.out);
  if (fatal) {
    const rival = strongestRival(fatal, seats);
    const when = fatal.round === 0 ? 'landing' : fatal.round === LAST_ROUND ? 'the last square' : roundLabel(fatal.round);
    return `You went out on ${when}: ${rival.name} had ${rival.gear} gear to your ${mine(fatal)?.gearBefore ?? 0}.`;
  }

  const rivals = outcome.winners.filter(seat => seat !== 0);
  const first = rivals.length > 0 ? nameOf(seats, rivals[0] as number) : 'Nobody';
  if (outcome.place === 1) {
    if (!outcome.shared) return `You had the most gear on the last square: ${outcome.gear}.`;
    return `You finished level with ${rivals.length > 1 ? `${first} and ${others(rivals.length - 1)}` : first} on gear and hearts.`;
  }

  const last = rounds.find(view => view.round === LAST_ROUND);
  const me = last ? mine(last) : undefined;
  if (last && me?.hurt) {
    const rival = strongestRival(last, seats);
    return `On the last square ${rival.name} had ${rival.gear} gear to your ${me.gearBefore}, so you lost a heart.`;
  }
  if (me) return `You matched ${first} on gear, but they had more hearts left.`;
  return `${first} finished ahead of you.`;
}

/** One thing to try on the next run. */
export function nextTimeLine(snapshot: RunSnapshot): string {
  const { rounds, seats } = snapshot;
  let missed: { view: RoundView; cell: Cell; gear: number; takers: number[] } | null = null;
  for (const view of rounds) {
    if (view.cell === null) continue;
    for (const crate of view.crates) {
      if (crate.takers.includes(0)) continue;
      if (!missed || crate.gear >= missed.gear) missed = { view, cell: crate.cell, gear: crate.gear, takers: crate.takers };
    }
  }
  if (missed) {
    const where = `+${missed.gear} crate on ${cellLabel(missed.cell)}`;
    const taker = missed.takers.length === 1 ? nameOf(seats, missed.takers[0] as number) : `${missed.takers.length} players`;
    const far = distance(missed.view.cell as Cell, missed.cell);
    if (far === 0) return `You reached the ${where}, but ${taker} had more gear. Arrive stronger, or pick a quieter square.`;
    const fate = missed.takers.length === 0 ? 'Nobody took it.' : missed.takers.length === 1 ? `${taker} took it.` : `${taker} split it.`;
    return `The ${where} was ${plural(far, 'square')} from where you stood on ${roundLabel(missed.view.round)}. ${fate}`;
  }

  const hurt = rounds.find(view => view.roster.find(entry => entry.seat === 0)?.hurt);
  if (hurt && hurt.cell !== null) {
    const where = hurt.round === 0 ? `landing on ${cellLabel(hurt.cell)}` : hurt.round === LAST_ROUND ? 'on the last square' : `on ${cellLabel(hurt.cell)} in ${roundLabel(hurt.round)}`;
    return `You lost a heart ${where}. Check the ▲ number before you share a square.`;
  }
  return 'A clean run. Try a practice run to test a different route.';
}

/** Time left until the next island opens at 00:00 UTC. */
export function nextIslandIn(now: number): string {
  const day = 86_400_000;
  const minutes = Math.floor((day - (now % day)) / 60_000);
  return minutes >= 60 ? `${Math.floor(minutes / 60)}h ${minutes % 60}m` : `${minutes}m`;
}

export function playLabel(card: StartCard): string {
  if (!card.loggedIn) return 'Log in to play';
  if (card.yours) return 'See your result';
  return card.inProgress ? 'Resume your run' : 'Play this island';
}

export function leaderLine(row: BoardRow): string {
  return `${row.shared ? 'Joint ' : ''}${ordinal(row.place)} · ${row.gear} gear · ${plural(row.hearts, 'heart')}${row.late ? ' · late' : ''}`;
}

/** The one line a first-time player is given for where they are in the move. */
export function coachLine(board: BoardView, choosing: boolean): string {
  if (choosing) return 'Gear is compared before anyone picks up, so a crate cannot save you from a stronger player.';
  if (board.round === 0) return 'The numbers on the map are gear. Collect more than the others before the last square.';
  return 'The most gear on a square takes everything there. Anyone with less loses a heart.';
}

const STOP_TAGS = ['L', '1', '2', '3', '▲'];

/** The player's route, one line per square they stood on: where, and what it brought them. */
export function routeSteps(snapshot: RunSnapshot): { tag: string; where: string; what: string }[] {
  const steps: { tag: string; where: string; what: string }[] = [];
  for (const view of snapshot.rounds) {
    const me = view.roster.find(entry => entry.seat === 0);
    if (view.cell === null || !me) continue;
    let what = me.gained > 0 ? `+${me.gained} gear` : 'nothing';
    if (me.out) what = 'out';
    else if (me.hurt) what = 'lost a heart';
    else if (view.round === LAST_ROUND) what = snapshot.outcome?.place === 1 ? (snapshot.outcome.shared ? 'joint win' : 'won') : 'held';
    steps.push({ tag: STOP_TAGS[view.round] ?? String(view.round), where: cellLabel(view.cell), what });
  }
  return steps;
}
