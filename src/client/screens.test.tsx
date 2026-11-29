import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { ResultsView, RunSnapshot, StartCard } from '../shared/protocol';
import { GameScreen } from './components/GameScreen';
import { ResultScreen } from './components/ResultScreen';
import { StartCardView } from './components/StartCardView';
import { runAfter } from './fixtures';

const noop = (): void => undefined;
const game = (snapshot: RunSnapshot, selected: number | null = null, error: string | null = null): string =>
  renderToStaticMarkup(<GameScreen snapshot={snapshot} selected={selected} busy={false} error={error} onSelect={noop} onConfirm={noop} />);
const count = (markup: string, needle: string): number => markup.split(needle).length - 1;

describe('game screen', () => {
  it('draws the landing board with the island, the round and all 49 squares', () => {
    const markup = game(runAfter(0));
    expect(markup).toContain('Stone Strand');
    expect(markup).toContain('Island 4');
    expect(markup).toContain('Heavy drop');
    expect(markup).toContain('Tap a square to land');
    expect(markup).toContain('Pick any square to land on.');
    expect(count(markup, 'class="fc-cell')).toBe(49);
  });

  it('describes the selected square and names the move on the button', () => {
    const snapshot = runAfter(2);
    const target = snapshot.board.legal[0] as number;
    const markup = game(snapshot, target);
    expect(markup).toMatch(/(Move to|Stay on) [A-G][1-7]/);
    expect(markup).toContain('fc-cell legal selected');
    expect(markup).not.toContain('Tap a square to move');
  });

  it('reports the round just played, with house players labelled', () => {
    const markup = game(runAfter(1));
    expect(markup).toContain('Landing · D2');
    expect(markup).toContain('House Heron');
    expect(markup).toContain('ann');
    expect(markup).toContain('Tap a square to move');
  });

  it('draws one pin for every other standing player', () => {
    const snapshot = runAfter(1);
    expect(count(game(snapshot), 'class="fc-pin')).toBe(snapshot.board.standing - 1);
  });

  it('coaches a first run and stays quiet afterwards', () => {
    expect(game(runAfter(1, { coach: true }), runAfter(1).board.legal[0] as number)).toContain('First run:');
    expect(game(runAfter(0, { coach: true }))).toContain('First run:');
    expect(game(runAfter(0))).not.toContain('First run:');
  });

  it('shows an error without losing the board', () => {
    const markup = game(runAfter(1), null, 'Something went wrong. Try again.');
    expect(markup).toContain('Something went wrong. Try again.');
    expect(count(markup, 'class="fc-cell')).toBe(49);
  });
});

describe('result screen', () => {
  const finished = runAfter(5, { outcome: { place: 2, shared: false, players: 6, gear: 4, hearts: 1, winners: [1] } });
  const row = (username: string, place: number, gear: number) => ({ username, place, shared: false, gear, hearts: 2, late: false });
  const results: ResultsView = {
    island: finished.island,
    played: 3,
    leaderboard: [row('ann', 1, 9), row('you', 2, 4), row('bob', 5, 1)],
    yours: { ...row('you', 2, 4), route: [10, 10, 10, 10], rank: 2 },
    landings: Array.from({ length: 49 }, (_, cell) => (cell === 10 ? 2 : cell === 30 ? 1 : 0)),
    winner: null,
    stats: { streak: 3, runs: 3, wins: 0 },
  };
  const now = Date.parse('2026-12-04T17:48:00Z');
  const screen = (snapshot: RunSnapshot, loaded: ResultsView | null, error: string | null = null): string =>
    renderToStaticMarkup(<ResultScreen snapshot={snapshot} results={loaded} busy={false} error={error} now={now} onPractice={noop} />);

  it('gives the place, the reason and something to try', () => {
    const markup = screen(finished, results);
    expect(markup).toContain('2nd');
    expect(markup).toContain('of 6');
    expect(markup).toContain('Why:');
    expect(markup).toContain('Next time:');
    expect(markup).toContain('Stone Strand');
  });

  it('draws the route, and offers the landing map once it is known', () => {
    const markup = screen(finished, results);
    expect(markup).toContain('Your route');
    expect(markup).toContain('Where everyone landed');
    expect(count(markup, 'class="fc-stop')).toBeGreaterThan(0);
    expect(screen(finished, { ...results, landings: null })).not.toContain('Where everyone landed');
  });

  it('lists the leaderboard with the player marked, the streak and the next island', () => {
    const markup = screen(finished, results);
    expect(markup).toContain('3 played');
    expect(markup).toContain('1st · 9 gear · 2 hearts');
    expect(count(markup, 'fc-row mine')).toBe(1);
    expect(markup).toContain('Streak: 3 days.');
    expect(markup).toContain('Next island in 6h 12m.');
    expect(markup).toContain('Practise this island');
  });

  it('still shows the result when the leaderboard could not be loaded', () => {
    const markup = screen(finished, null);
    expect(markup).toContain('2nd');
    expect(markup).toContain('Your route');
    expect(markup).not.toContain('played');
  });

  it('says so when a practice run could not be started', () => {
    expect(screen(finished, results, 'Something went wrong. Try again.')).toContain('Something went wrong. Try again.');
  });

  it('labels a practice run and offers another', () => {
    const markup = screen({ ...finished, practice: true }, results);
    expect(markup).toContain('Practice run');
    expect(markup).toContain('Practise again');
  });
});

describe('start card', () => {
  const card = (overrides: Partial<StartCard> = {}): StartCard => ({
    island: { id: '2026-12-04', number: 4, name: 'Stone Strand', twist: 'heavy-drop' },
    played: 17,
    loggedIn: true,
    yours: null,
    inProgress: false,
    yesterday: { username: 'drift_marlow', gear: 14 },
    streak: 3,
    ...overrides,
  });
  const start = (shown: StartCard | null, error: string | null = null): string => renderToStaticMarkup(<StartCardView card={shown} error={error} onPlay={noop} />);

  it('introduces the island, its twist and who has played', () => {
    const markup = start(card());
    expect(markup).toContain('Final Circle');
    expect(markup).toContain('Island 4');
    expect(markup).toContain('Stone Strand');
    expect(markup).toContain('Heavy drop');
    expect(markup).toContain('The last crate is worth 8.');
    expect(markup).toContain('17');
    expect(markup).toContain('drift_marlow');
    expect(markup).toContain('won the island before with 14 gear');
    expect(markup).toContain('3 days');
    expect(markup).toContain('Play this island');
  });

  it('leaves out what it does not know', () => {
    const markup = start(card({ played: 0, yesterday: null, streak: 1 }));
    expect(markup).toContain('Be the first to land');
    expect(markup).not.toContain('won the island before');
    expect(markup).not.toContain('your streak');
  });

  it('offers the right next step to each visitor', () => {
    expect(start(card({ loggedIn: false }))).toContain('Log in to play');
    expect(start(card({ inProgress: true }))).toContain('Resume your run');
    const done = start(card({ yours: { username: 'you', place: 2, shared: true, gear: 9, hearts: 1, late: false } }));
    expect(done).toContain('See your result');
    expect(done).toContain('You finished joint 2nd with 9 gear.');
  });

  it('says so while loading and when the island cannot be loaded', () => {
    expect(start(null)).toContain('Loading');
    expect(start(null, 'The island could not be loaded.')).toContain('The island could not be loaded.');
  });
});
