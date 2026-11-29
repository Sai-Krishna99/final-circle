import { describe, expect, it } from 'vitest';
import { newMatch } from '../shared/engine/match';
import { flatIsland, smallConfig } from '../shared/engine/testing';
import type { BoardRow, RunOutcome, RunSnapshot, SeatName, StartCard } from '../shared/protocol';
import { boardView, type RosterEntry, type RoundView } from '../shared/view';
import { actionLabel, briefing, howItWorks, coachLine, crateLine, describeRound, leaderLine, nextIslandIn, nextTimeLine, ordinal, playLabel, roundLabel, routeSteps, squareIntel, todayLabel, whyLine, winnerLine, winnerSteps } from './copy';

const seats: SeatName[] = [
  { name: 'you', house: false },
  { name: 'ann', house: false },
  { name: 'House Heron', house: true },
  { name: 'bob', house: false },
];

const entry = (seat: number, gearBefore: number, overrides: Partial<RosterEntry> = {}): RosterEntry => ({ seat, gearBefore, gained: 0, hurt: false, out: false, ...overrides });
const view = (roster: RosterEntry[], overrides: Partial<RoundView> = {}): RoundView => ({ round: 1, cell: 17, prize: 0, roster, crates: [], ...overrides });
const outcome = (overrides: Partial<RunOutcome>): RunOutcome => ({ place: 5, shared: false, players: 24, gear: 3, hearts: 1, winners: [1], ...overrides });

describe('labels', () => {
  it('names the rounds', () => {
    expect([0, 1, 2, 3, 4].map(roundLabel)).toEqual(['Landing', 'Move 1', 'Move 2', 'Move 3', 'Last square']);
  });

  it('writes ordinals', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 101, 111].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '23rd', '101st', '111th']);
  });

  it('labels the action button for each situation', () => {
    const fresh = newMatch(flatIsland(), smallConfig(2));
    const landing = boardView(fresh, 0);
    expect(actionLabel(landing, null)).toBe('Tap a square to land');
    expect(actionLabel(landing, 17)).toBe('Land on D3');
    const moving = boardView({ ...fresh, round: 2, position: [17, 30] }, 0);
    expect(actionLabel(moving, null)).toBe('Tap a square to move');
    expect(actionLabel(moving, 17)).toBe('Stay on D3');
    expect(actionLabel(moving, 24)).toBe('Move to D4');
    const last = boardView({ ...fresh, round: 4, position: [17, 30] }, 0);
    expect(actionLabel(last, null)).toBe('Go to the last square');
    expect(actionLabel(last, 24)).toBe('Go to the last square');
  });
});

describe('describeRound', () => {
  it('describes being alone', () => {
    expect(describeRound(view([entry(0, 0, { gained: 2 })], { prize: 2 }), seats)).toEqual({ tone: 'good', text: 'D3: nobody else here. You pick up 2 gear.' });
    expect(describeRound(view([entry(0, 1)]), seats)).toEqual({ tone: 'plain', text: 'D3: nobody else here, and nothing to pick up.' });
  });

  it('describes being the strongest', () => {
    expect(describeRound(view([entry(0, 5, { gained: 3 }), entry(1, 2, { hurt: true })], { prize: 3 }), seats)).toEqual({ tone: 'good', text: 'D3: you had the most gear (5 vs 2). You take the 3 gear.' });
    expect(describeRound(view([entry(0, 5), entry(1, 2, { hurt: true })]), seats)).toEqual({ tone: 'good', text: 'D3: you had the most gear (5 vs 2). Nothing to take here.' });
  });

  it('describes a tie for strongest', () => {
    expect(describeRound(view([entry(0, 1, { gained: 1 }), entry(1, 1, { gained: 1 }), entry(3, 1, { gained: 1 })], { prize: 2 }), seats)).toEqual({ tone: 'good', text: 'D3: tied on 1 gear with 2 others. You split the gear: +1 each.' });
    expect(describeRound(view([entry(0, 0), entry(1, 0)]), seats)).toEqual({ tone: 'plain', text: 'D3: tied on 0 gear with 1 other. Nothing to split, and nobody is hurt.' });
  });

  it('describes being beaten', () => {
    expect(describeRound(view([entry(1, 5, { gained: 1 }), entry(0, 2, { hurt: true })], { prize: 1 }), seats)).toEqual({ tone: 'bad', text: 'D3: ann had 5 gear to your 2. You lose a heart.' });
    expect(describeRound(view([entry(1, 5), entry(0, 2, { hurt: true, out: true })]), seats)).toEqual({ tone: 'bad', text: 'D3: ann had 5 gear to your 2. You lose a heart. You are out.' });
    expect(describeRound(view([entry(1, 5), entry(3, 5), entry(0, 2, { hurt: true })]), seats)).toEqual({ tone: 'bad', text: 'D3: 2 players had 5 gear to your 2. You lose a heart.' });
  });

  it('names a house player as it is labelled', () => {
    expect(describeRound(view([entry(2, 4), entry(0, 1, { hurt: true })]), seats)?.text).toBe('D3: House Heron had 4 gear to your 1. You lose a heart.');
  });

  it('speaks of the last square by name', () => {
    expect(describeRound(view([entry(0, 9), entry(1, 4, { hurt: true })], { round: 4, cell: 24 }), seats)).toEqual({ tone: 'good', text: 'The last square: you had the most gear (9 vs 4). You win the match.' });
    expect(describeRound(view([entry(0, 4), entry(1, 4)], { round: 4, cell: 24 }), seats)).toEqual({ tone: 'plain', text: 'The last square: tied on 4 gear with 1 other. Hearts decide who is ahead.' });
    expect(describeRound(view([entry(1, 9), entry(0, 4, { hurt: true })], { round: 4, cell: 24 }), seats)?.text).toBe('The last square: ann had 9 gear to your 4. You lose a heart.');
  });

  it('says nothing for a player who was already out', () => {
    expect(describeRound(view([], { cell: null }), seats)).toBeNull();
  });
});

describe('crateLine', () => {
  const crate = (takers: number[], contenders: number) => view([entry(0, 0)], { crates: [{ cell: 31, gear: 4, takers, contenders }] });

  it('says who took the crate', () => {
    expect(crateLine(crate([1], 2), seats)).toBe('Crate: ann took it at D5.');
    expect(crateLine(crate([1, 3, 2], 3), seats)).toBe('Crate: 3 players split it at D5.');
    expect(crateLine(crate([], 0), seats)).toBe('Crate: nobody reached D5. The storm has it now.');
  });

  it('says nothing when the player took it, shared in it, or no crate landed', () => {
    expect(crateLine(crate([0], 1), seats)).toBeNull();
    expect(crateLine(crate([0, 1], 2), seats)).toBeNull();
    expect(crateLine(view([entry(0, 0)]), seats)).toBeNull();
  });

  it('reports two crates landing in one round', () => {
    const both = view([entry(0, 0)], { crates: [{ cell: 31, gear: 4, takers: [1], contenders: 1 }, { cell: 10, gear: 4, takers: [], contenders: 0 }] });
    expect(crateLine(both, seats)).toBe('Crate: ann took it at D5. Crate: nobody reached D2. The storm has it now.');
  });
});

describe('briefing', () => {
  const crates = [
    { round: 1, cell: 8, gear: 3 },
    { round: 2, cell: 23, gear: 4 },
    { round: 3, cell: 12, gear: 8 },
  ];
  const fresh = newMatch(flatIsland({}, crates, 18), smallConfig(2));

  it('tells a landing player what to do and where the first crate will fall', () => {
    expect(briefing(boardView(fresh, 0))).toEqual(['Pick any square to land on.', 'Next crate: +3 on B2.', 'Everyone ends on the last square, marked with a triangle.']);
  });

  it('names this move\'s crate, the next one and the storm', () => {
    expect(briefing(boardView({ ...fresh, round: 2, position: [24, 30] }, 0))).toEqual([
      'A +4 crate lands on C4 this move.',
      'Next crate: +8 on F2.',
      'The storm closes to 2 squares from the last square.',
    ]);
    expect(briefing(boardView({ ...fresh, round: 3, position: [24, 30] }, 0))).toEqual(['A +8 crate lands on F2 this move.', 'The storm closes to 1 square from the last square.']);
  });

  it('explains the last round and says nothing once the match is over', () => {
    expect(briefing(boardView({ ...fresh, round: 4, position: [24, 30] }, 0))).toEqual(['Everyone still standing meets on the last square.', 'The most gear there wins.']);
    expect(briefing(boardView({ ...fresh, round: 5, position: [18, 18] }, 0))).toEqual([]);
  });
});

describe('squareIntel', () => {
  const crates = [{ round: 2, cell: 23, gear: 4 }];
  const island = flatIsland({ 16: 2, 23: 1 }, crates, 18);
  const at = (fog = false) => boardView({ ...newMatch(island, smallConfig(5, { fog })), round: 2, position: [24, 10, 10, 25, 31], gear: [3, 5, 1, 3, 2] }, 0);

  it('describes a crate square with gear already on the ground', () => {
    expect(squareIntel(at(), 23)).toEqual({ title: 'C4', gear: 'The +4 crate lands here this move, on top of 1 gear on the ground.', crowd: 'Nobody else is here right now. Others can still walk in.' });
  });

  it('describes plain ground, bare ground, the last square and where you stand', () => {
    expect(squareIntel(at(), 16).gear).toBe('2 gear on the ground.');
    expect(squareIntel(at(), 17).gear).toBe('Nothing on the ground.');
    expect(squareIntel(at(), 18)).toMatchObject({ title: 'E3 · the last square', gear: 'No gear here. This is where the island ends.' });
    expect(squareIntel(at(), 24).title).toBe('D4 · where you are');
  });

  it('says what would happen against the players already there', () => {
    expect(squareIntel(at(), 10).crowd).toBe('2 players are here now, the strongest with 5 gear. If they stay, you lose a heart.');
    expect(squareIntel(at(), 25).crowd).toBe('1 player is here now, with 3 gear. Level with you, so you would split.');
    expect(squareIntel(at(), 31).crowd).toBe('1 player is here now, with 2 gear. You would take the square.');
  });

  it('admits what the fog hides', () => {
    expect(squareIntel(at(true), 10).crowd).toBe('2 players are here now. The fog hides their gear.');
  });

  it('explains that nobody can be seen before landing', () => {
    expect(squareIntel(boardView(newMatch(island, smallConfig(5)), 0), 16)).toEqual({ title: 'C3', gear: '2 gear on the ground.', crowd: 'Everyone lands at the same moment, so nobody is here yet.' });
  });
});

describe('result explanations', () => {
  const board = boardView({ ...newMatch(flatIsland(), smallConfig(4)), round: 5, position: [24, 24, 24, 24] }, 0);
  const snap = (rounds: RoundView[], result: Partial<RunOutcome>): RunSnapshot => ({
    island: { id: '2026-12-01', number: 1, name: 'Stone Strand', twist: 'none', lastSquare: 24, hearts: 2 },
    practice: false,
    coach: false,
    seats,
    board,
    rounds,
    outcome: outcome(result),
    winner: null,
  });
  const quiet = view([entry(0, 2, { gained: 1 })], { round: 3, cell: 17 });

  it('explains a win and a joint win', () => {
    const last = view([entry(0, 9), entry(1, 4, { hurt: true })], { round: 4, cell: 24 });
    expect(whyLine(snap([last], { place: 1, gear: 9, winners: [0] }))).toBe('You had the most gear on the last square: 9.');
    const level = view([entry(0, 9), entry(1, 9)], { round: 4, cell: 24 });
    expect(whyLine(snap([level], { place: 1, shared: true, gear: 9, winners: [0, 1] }))).toBe('You finished level with ann on gear and hearts.');
    expect(whyLine(snap([level], { place: 1, gear: 9, winners: [0] }))).toBe('You were level with ann on 9 gear on the last square, and had more hearts left.');
  });

  it('names the round and the player that put you out', () => {
    const fatal = view([entry(1, 6, { gained: 2 }), entry(0, 2, { hurt: true, out: true })], { round: 2, cell: 23 });
    expect(whyLine(snap([fatal], { place: 20 }))).toBe('You went out on Move 2: ann had 6 gear to your 2.');
    const atTheEnd = view([entry(2, 10), entry(0, 0, { hurt: true, out: true })], { round: 4, cell: 24 });
    expect(whyLine(snap([atTheEnd], { place: 12 }))).toBe('You went out on the last square: House Heron had 10 gear to your 0.');
  });

  it('explains a heart lost on the last square', () => {
    const last = view([entry(2, 13), entry(0, 9, { hurt: true })], { round: 4, cell: 24 });
    expect(whyLine(snap([last], { place: 4, gear: 9, winners: [2] }))).toBe('On the last square House Heron had 13 gear to your 9, so you lost a heart.');
  });

  it('explains finishing level on gear but behind on hearts', () => {
    const last = view([entry(0, 9), entry(3, 9)], { round: 4, cell: 24 });
    expect(whyLine(snap([last], { place: 2, gear: 9, winners: [3] }))).toBe('You matched bob on gear, but they had more hearts left.');
  });

  it('points at the biggest crate you did not take and how far away you were', () => {
    const missed = view([entry(0, 2)], { round: 3, cell: 23, crates: [{ cell: 12, gear: 8, takers: [1], contenders: 2 }] });
    const small = view([entry(0, 2)], { round: 2, cell: 24, crates: [{ cell: 26, gear: 4, takers: [], contenders: 0 }] });
    expect(nextTimeLine(snap([small, missed], {}))).toBe('The +8 crate on F2 was 2 squares from you when Move 3 began. ann took it.');
    expect(nextTimeLine(snap([small], {}))).toBe('The +4 crate on F4 was 2 squares from you when Move 2 began. Nobody took it.');
  });

  it('says so when you reached a crate and someone stronger took it', () => {
    const beaten = view([entry(1, 6, { gained: 8 }), entry(0, 2, { hurt: true })], { round: 3, cell: 12, crates: [{ cell: 12, gear: 8, takers: [1], contenders: 2 }] });
    expect(nextTimeLine(snap([beaten], {}))).toBe('You reached the +8 crate on F2, but ann had more gear. Arrive stronger, or pick a quieter square.');
  });

  it('lists each stop of the route with what it brought', () => {
    const landing = view([entry(0, 0, { gained: 2 })], { round: 0, cell: 30 });
    const fight = view([entry(1, 6), entry(0, 2, { hurt: true })], { round: 1, cell: 24 });
    const end = view([entry(0, 9), entry(1, 4, { hurt: true })], { round: 4, cell: 18 });
    expect(routeSteps(snap([landing, fight, quiet, end], { place: 1, winners: [0] }))).toEqual([
      { tag: 'L', where: 'C5', what: '+2 gear' },
      { tag: '1', where: 'D4', what: 'lost a heart' },
      { tag: '3', where: 'D3', what: '+1 gear' },
      { tag: '▲', where: 'E3', what: 'won' },
    ]);
    const fatal = view([entry(1, 6), entry(0, 2, { hurt: true, out: true })], { round: 2, cell: 23 });
    const after = view([], { round: 3, cell: null });
    expect(routeSteps(snap([landing, fatal, after], { place: 20 }))).toEqual([
      { tag: 'L', where: 'C5', what: '+2 gear' },
      { tag: '2', where: 'C4', what: 'out' },
    ]);
  });

  it('walks through the winner\'s route, stop by stop', () => {
    const stops = [{ cell: 2, gear: 2 }, { cell: 10, gear: 5 }, { cell: 17, gear: 5 }, { cell: 17, gear: 10 }, { cell: 24, gear: 11 }];
    const beaten = { ...snap([quiet], { place: 3, winners: [2] }), winner: { seat: 2, stops } };
    expect(winnerLine(beaten)).toBe('Match winner: House Heron');
    expect(winnerSteps(beaten)).toEqual([
      { tag: 'L', where: 'C1', what: '2 gear' },
      { tag: '1', where: 'D2', what: '5 gear' },
      { tag: '2', where: 'D3', what: '5 gear' },
      { tag: '3', where: 'D3', what: '10 gear' },
      { tag: '▲', where: 'D4', what: '11 gear' },
    ]);
    const joint = { ...snap([quiet], { place: 1, shared: true, winners: [0, 1] }), winner: { seat: 1, stops } };
    expect(winnerLine(joint)).toBe('Joint winner: ann');
    expect(winnerLine(snap([quiet], { place: 1, winners: [0] }))).toBeNull();
    expect(winnerSteps(snap([quiet], { place: 1, winners: [0] }))).toEqual([]);
  });

  it('falls back to the heart you lost, then to a practice run', () => {
    const hurt = view([entry(1, 6), entry(0, 2, { hurt: true })], { round: 1, cell: 9 });
    expect(nextTimeLine(snap([hurt, quiet], {}))).toBe('You lost a heart on C2 in Move 1. Check the ▲ number before you share a square.');
    expect(nextTimeLine(snap([quiet], {}))).toBe('A clean run. Try a practice run to test a different route.');
  });

  it('only gives advice the player could have acted on', () => {
    const hurt = view([entry(1, 6), entry(0, 2, { hurt: true })], { round: 1, cell: 9 });
    const foggy = { ...snap([hurt, quiet], {}), board: { ...board, fog: true } };
    expect(nextTimeLine(foggy)).toBe('You lost a heart on C2 in Move 1. In fog you cannot see gear, so a crowded square is a gamble.');
    const last = view([entry(2, 13), entry(0, 9, { hurt: true })], { round: 4, cell: 24 });
    expect(nextTimeLine(snap([quiet, last], {}))).toBe('You lost a heart on the last square. Whoever holds the most gear there is never hurt, so arrive with more.');
  });
});

describe('coachLine', () => {
  const fresh = newMatch(flatIsland(), smallConfig(2));

  it('gives the core rule before the first tap', () => {
    expect(coachLine(boardView(fresh, 0), false)).toBe('The numbers on the map are gear. The most gear on a square takes everything there, and anyone with less loses a heart.');
  });

  it('explains a square being weighed up, and the goal between moves', () => {
    const moving = boardView({ ...fresh, round: 2, position: [17, 30] }, 0);
    expect(coachLine(moving, true)).toBe('Gear is compared before anyone picks up, so a crate cannot save you from a stronger player.');
    expect(coachLine(moving, false)).toBe('Tap a ringed square to plan your move. Reach the last square with the most gear to win.');
  });
});

describe('small labels', () => {
  it('counts down to the next island at midnight UTC', () => {
    expect(nextIslandIn(Date.parse('2026-12-01T17:48:00Z'))).toBe('6h 12m');
    expect(nextIslandIn(Date.parse('2026-12-01T23:15:30Z'))).toBe('44m');
  });

  it('names today\'s island for a visitor on an older one', () => {
    expect(todayLabel({ number: 7, name: 'Gull Reach', url: 'https://example.test/' })).toBe('Today\'s island: #7 Gull Reach');
  });

  it('labels the start button for each visitor', () => {
    const card = (overrides: Partial<StartCard>): StartCard => ({
      island: { id: '2026-12-01', number: 1, name: 'Stone Strand', twist: 'none', lastSquare: 24, hearts: 2 },
      played: 0,
      loggedIn: true,
      yours: null,
      inProgress: false,
      yesterday: null,
      streak: 0,
      today: null,
      ...overrides,
    });
    const row: BoardRow = { username: 'you', place: 4, shared: false, gear: 9, hearts: 1, late: false };
    expect(playLabel(card({ loggedIn: false }))).toBe('Log in to play');
    expect(playLabel(card({ yours: row }))).toBe('See your result');
    expect(playLabel(card({ inProgress: true }))).toBe('Resume your run');
    expect(playLabel(card({}))).toBe('Play this island');
  });

  it('writes a leaderboard line', () => {
    const row: BoardRow = { username: 'ann', place: 1, shared: false, gear: 15, hearts: 2, late: false };
    expect(leaderLine(row)).toBe('1st · 15 gear · 2 hearts');
    expect(leaderLine({ ...row, place: 2, shared: true, hearts: 1, late: true })).toBe('Joint 2nd · 15 gear · 1 heart · late');
  });
});

describe('how it works', () => {
  const island = (twist: 'none' | 'three-hearts' | 'fog', hearts: number) => ({ id: '2026-12-01', number: 1, name: 'Stone Strand', twist, lastSquare: 24, hearts });

  it('states the rules as the game applies them', () => {
    expect(howItWorks(island('none', 2))).toEqual([
      { title: 'The goal', text: 'Outlast the others and reach the last square with the most gear. Places go by how far you got, then gear, then hearts.' },
      { title: 'A round', text: 'Everyone picks a square at the same moment: a landing, three moves of up to one square, then the last square.' },
      { title: 'Sharing a square', text: 'Gear is compared before anyone picks up. The most gear takes everything on the square. Players level on the most split it, rounding up.' },
      { title: 'Hearts', text: 'Anyone on the square with less gear loses a heart. You start with 2. Lose them all and you are out.' },
      { title: 'Crates and the storm', text: 'A crate lands on Moves 1, 2 and 3; the map shows this move\'s and the next. The storm closes in each round, and squares it covers can no longer be entered.' },
      { title: 'One official run', text: 'Your first run on an island is official and goes on the leaderboard. After it you can play again for practice.' },
    ]);
  });

  it('uses the island\'s own hearts and adds its twist', () => {
    const three = howItWorks(island('three-hearts', 3));
    expect(three[3]!.text).toContain('You start with 3.');
    expect(three).toHaveLength(7);
    expect(three[6]).toEqual({ title: 'This island', text: 'Three hearts. Everyone starts with three hearts.' });
    expect(howItWorks(island('fog', 2))[6]).toEqual({ title: 'This island', text: 'Fog bank. You can see how many players are on a square, not their gear.' });
  });
});
