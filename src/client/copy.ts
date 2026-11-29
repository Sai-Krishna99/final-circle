import { LAST_ROUND } from '../shared/engine/config';
import { cellLabel, distance, type Cell } from '../shared/engine/grid';
import type { BoardRow, IslandSummary, RunSnapshot, SeatName, StartCard, TodayLink } from '../shared/protocol';
import { TWIST_INFO } from '../shared/twists';
import type { BoardView, RoundView } from '../shared/view';
import { ordinal } from '../shared/words';
import { othersAt } from './boardModel';

/** Every sentence the screen shows about a match. Pure, so it is tested without a browser. */

const ROUND_LABELS = ['Landing', 'Move 1', 'Move 2', 'Move 3', 'Last square'];

export function roundLabel(round: number): string {
  return ROUND_LABELS[round] ?? `Round ${round}`;
}

export { ordinal };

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
      return `Crate: nobody reached ${where}. The storm has it now.`;
    });
  return lines.length > 0 ? lines.join(' ') : null;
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
    const when = fatal.round === LAST_ROUND ? 'the last square' : roundLabel(fatal.round);
    return `You went out on ${when}: ${rival.name} had ${rival.gear} gear to your ${mine(fatal)?.gearBefore ?? 0}.`;
  }

  const rivals = outcome.winners.filter(seat => seat !== 0);
  const first = rivals.length > 0 ? nameOf(seats, rivals[0] as number) : 'Nobody';
  const last = rounds.find(view => view.round === LAST_ROUND);
  const me = last ? mine(last) : undefined;
  if (outcome.place === 1) {
    if (outcome.shared) return `You finished level with ${rivals.length > 1 ? `${first} and ${others(rivals.length - 1)}` : first} on gear and hearts.`;
    // Level on gear with someone who had fewer hearts: the win came from hearts, not gear.
    const level = last && me ? last.roster.filter(entry => entry.seat !== 0 && entry.gearBefore === me.gearBefore) : [];
    if (me && level.length > 0) {
      const who = level.length === 1 ? nameOf(seats, (level[0] as (typeof level)[number]).seat) : `${level.length} players`;
      return `You were level with ${who} on ${me.gearBefore} gear on the last square, and had more hearts left.`;
    }
    return `You had the most gear on the last square: ${outcome.gear}.`;
  }

  if (last && me?.hurt) {
    const rival = strongestRival(last, seats);
    return `On the last square ${rival.name} had ${rival.gear} gear to your ${me.gearBefore}, so you lost a heart.`;
  }
  if (me) return `You matched ${first} on gear, but they had more hearts left.`;
  return `${first} finished ahead of you.`;
}

/** One thing to try on the next run. Only advice the player could have acted on. */
export function nextTimeLine(snapshot: RunSnapshot): string {
  const { rounds, seats, board } = snapshot;
  const mine = (view: RoundView) => view.roster.find(entry => entry.seat === 0);

  let missed: { view: RoundView; from: Cell; cell: Cell; gear: number; takers: number[] } | null = null;
  rounds.forEach((view, index) => {
    if (view.cell === null) return;
    for (const crate of view.crates) {
      if (crate.takers.includes(0)) continue;
      // Measured from where the player stood when the move began, which is what decided their reach.
      const from = rounds[index - 1]?.cell ?? view.cell;
      if (!missed || crate.gear >= missed.gear) missed = { view, from, cell: crate.cell, gear: crate.gear, takers: crate.takers };
    }
  });
  if (missed) {
    const { view, from, cell, gear, takers } = missed as { view: RoundView; from: Cell; cell: Cell; gear: number; takers: number[] };
    const where = `+${gear} crate on ${cellLabel(cell)}`;
    const taker = takers.length === 1 ? nameOf(seats, takers[0] as number) : `${takers.length} players`;
    if (view.cell === cell) return `You reached the ${where}, but ${taker} had more gear. Arrive stronger, or pick a quieter square.`;
    const fate = takers.length === 0 ? 'Nobody took it.' : takers.length === 1 ? `${taker} took it.` : `${taker} split it.`;
    const far = distance(from, cell);
    if (far === 0) return `You walked away from the ${where} on ${roundLabel(view.round)}. ${fate}`;
    return `The ${where} was ${plural(far, 'square')} from you when ${roundLabel(view.round)} began. ${fate}`;
  }

  const early = rounds.find(view => view.cell !== null && view.round !== LAST_ROUND && mine(view)?.hurt);
  if (early && early.cell !== null) {
    const advice = board.fog ? 'In fog you cannot see gear, so a crowded square is a gamble.' : 'Check the ▲ number before you share a square.';
    return `You lost a heart on ${cellLabel(early.cell)} in ${roundLabel(early.round)}. ${advice}`;
  }
  if (rounds.some(view => view.round === LAST_ROUND && mine(view)?.hurt)) {
    return 'You lost a heart on the last square. Whoever holds the most gear there is never hurt, so arrive with more.';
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
  if (board.round === 0) return 'The numbers on the map are gear. The most gear on a square takes everything there, and anyone with less loses a heart.';
  return 'Tap a ringed square to plan your move. Reach the last square with the most gear to win.';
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

/** Who won the player's match, when it was not the player alone. Short enough for one line beside the map. */
export function winnerLine(snapshot: RunSnapshot): string | null {
  const { winner, outcome, seats } = snapshot;
  if (!winner || !outcome) return null;
  const name = seats[winner.seat]?.name ?? 'another player';
  return `${outcome.winners.length > 1 ? 'Joint winner' : 'Match winner'}: ${name}`;
}

/** The winner's route, one line per round: where they stood and the gear they held afterwards. */
export function winnerSteps(snapshot: RunSnapshot): { tag: string; where: string; what: string }[] {
  return (snapshot.winner?.stops ?? []).map((stop, round) => ({ tag: STOP_TAGS[round] ?? String(round), where: cellLabel(stop.cell), what: `${stop.gear} gear` }));
}

/** The button that takes a visitor on an older island to today's. */
export function todayLabel(today: TodayLink): string {
  return `Today's island: #${today.number} ${today.name}`;
}

/** The rules in a few short entries, with this island's own numbers. Never required reading. */
export function howItWorks(island: IslandSummary): { title: string; text: string }[] {
  const entries = [
    { title: 'The goal', text: 'Outlast the others and reach the last square with the most gear. Places go by how far you got, then gear, then hearts.' },
    { title: 'A round', text: 'Everyone picks a square at the same moment: a landing, three moves of up to one square, then the last square.' },
    { title: 'Sharing a square', text: 'Gear is compared before anyone picks up. The most gear takes everything on the square. Players level on the most split it, rounding up.' },
    { title: 'Hearts', text: `Anyone on the square with less gear loses a heart. You start with ${island.hearts}. Lose them all and you are out.` },
    { title: 'Crates and the storm', text: 'A crate lands on Moves 1, 2 and 3; the map shows this move\'s and the next. The storm closes in each round, and squares it covers can no longer be entered.' },
    { title: 'One official run', text: 'Your first run on an island is official and goes on the leaderboard. After it you can play again for practice.' },
  ];
  if (island.twist !== 'none') entries.push({ title: 'This island', text: `${TWIST_INFO[island.twist].label}. ${TWIST_INFO[island.twist].blurb}` });
  return entries;
}
