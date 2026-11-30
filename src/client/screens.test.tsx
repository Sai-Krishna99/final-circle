import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { ResultsView, RunSnapshot, StartCard } from '../shared/protocol';
import { centre } from './boardModel';
import { GameScreen } from './components/GameScreen';
import { HelpSheet } from './components/HelpSheet';
import { ResultReview } from './components/ResultReview';
import { ResultScreen } from './components/ResultScreen';
import { RoundCard } from './components/RoundCard';
import { StartCardView } from './components/StartCardView';
import { SEATS, runAfter } from './fixtures';

const noop = (): void => undefined;
const game = (snapshot: RunSnapshot, selected: number | null = null, extra: { error?: string; help?: boolean; sound?: boolean } = {}): string =>
  renderToStaticMarkup(
    <GameScreen
      snapshot={snapshot}
      selected={selected}
      busy={false}
      error={extra.error ?? null}
      help={extra.help ?? false}
      sound={extra.sound ?? false}
      onSelect={noop}
      onConfirm={noop}
      onHelp={noop}
      onSound={noop}
      onReport={noop}
    />,
  );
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

  it('describes each square in words and announces the card when it changes', () => {
    const markup = game(runAfter(2));
    expect(markup).toMatch(/aria-label="[A-G][1-7]\. [^"]*You can move here\."/);
    expect(markup).toMatch(/aria-label="[A-G][1-7]\. In the storm\."/);
    expect(markup).toContain('class="fc-card" aria-live="polite"');
  });

  it('draws as many heart slots as the island starts with', () => {
    const snapshot = runAfter(1);
    const markup = game({ ...snapshot, island: { ...snapshot.island, hearts: 4 } });
    expect(markup).toMatch(/aria-label="\d of 4 hearts left"/);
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

  it('coaches a first run at every step and stays quiet afterwards', () => {
    expect(game(runAfter(0, { coach: true }))).toContain('The most gear on a square takes everything there');
    expect(game(runAfter(1, { coach: true }), runAfter(1).board.legal[0] as number)).toContain('First run:');
    expect(game(runAfter(1, { coach: true }))).toContain('First run:');
    expect(game(runAfter(0))).not.toContain('First run:');
    expect(game(runAfter(1))).not.toContain('First run:');
  });

  it('reports the crate before the list of players, so it is never the line that gets cut', () => {
    const view = { round: 3, cell: 17, prize: 0, roster: [{ seat: 1, gearBefore: 6, gained: 0, hurt: false, out: false }, { seat: 0, gearBefore: 2, gained: 0, hurt: true, out: false }], crates: [{ cell: 12, gear: 8, takers: [3], contenders: 2 }] };
    const markup = renderToStaticMarkup(<RoundCard view={view} seats={SEATS} ahead={['The most gear there wins.']} coach={null} />);
    expect(markup.indexOf('Crate: bob took it at F2.')).toBeGreaterThan(-1);
    expect(markup.indexOf('Crate: bob took it at F2.')).toBeLessThan(markup.indexOf('fc-rows'));
    expect(markup.indexOf('fc-rows')).toBeLessThan(markup.indexOf('The most gear there wins.'));
  });

  it('does not explain a symbol the fog has removed', () => {
    expect(game(runAfter(1))).toContain('strongest there');
    expect(game(runAfter(1, {}, { fog: true }))).not.toContain('strongest there');
  });

  it('keeps the map key on screen for a first run', () => {
    expect(game(runAfter(1, { coach: true }))).toContain('class="fc-game coached"');
    expect(game(runAfter(1))).toContain('class="fc-game"');
  });

  it('dims gear the storm has taken', () => {
    expect(game(runAfter(0))).not.toContain('fc-ground lost');
    expect(game(runAfter(3))).toContain('fc-ground lost');
  });

  it('shows an error without losing the board', () => {
    const markup = game(runAfter(1), null, { error: 'Something went wrong. Try again.' });
    expect(markup).toContain('Something went wrong. Try again.');
    expect(count(markup, 'class="fc-cell')).toBe(49);
  });
});

describe('how it works', () => {
  it('lists every rule in a dialog that can be closed', () => {
    const markup = renderToStaticMarkup(<HelpSheet island={runAfter(0).island} onClose={noop} onReport={noop} />);
    expect(markup).toContain('role="dialog"');
    expect(markup).toContain('aria-modal="true"');
    expect(markup).toContain('aria-labelledby="fc-help-title"');
    expect(markup).toMatch(/<h2 id="fc-help-title"[^>]*tabindex="-1"/);
    expect(markup).toContain('How it works');
    for (const title of ['The goal', 'A round', 'Sharing a square', 'Hearts', 'Crates and the storm', 'One official run', 'This island']) expect(markup).toContain(title);
    expect(markup).toContain('The last crate is worth 8.');
    expect(markup).toMatch(/<button[^>]*>Close<\/button>/);
  });

  it('links to the privacy policy and terms, and to a way of reporting a problem when there is one', () => {
    const sheet = (onReport: (() => void) | null): string => renderToStaticMarkup(<HelpSheet island={runAfter(0).island} onClose={noop} onReport={onReport} />);
    expect(sheet(noop)).toMatch(/<button[^>]*>Privacy<\/button>/);
    expect(sheet(noop)).toMatch(/<button[^>]*>Terms<\/button>/);
    expect(sheet(noop)).toMatch(/<button[^>]*>Report a problem<\/button>/);
    expect(sheet(null)).not.toContain('Report a problem');
    expect(sheet(null)).toMatch(/<button[^>]*>Privacy<\/button>/);
  });

  it('is offered on the game screen and drawn over the board only when asked for', () => {
    const closed = game(runAfter(1));
    expect(closed).toContain('aria-label="How it works"');
    expect(closed).toContain('aria-expanded="false"');
    expect(closed).not.toContain('role="dialog"');
    const open = game(runAfter(1), null, { help: true });
    expect(open).toContain('role="dialog"');
    expect(open).toContain('aria-expanded="true"');
    expect(count(open, 'class="fc-cell')).toBe(49);
  });

  it('puts the game out of reach while the sheet is open, and back in reach when it closes', () => {
    expect(game(runAfter(1), null, { help: true })).toContain('<div class="fc-under" inert="">');
    expect(game(runAfter(1))).toContain('<div class="fc-under">');
  });

  it('is offered on the result screen too', () => {
    const finished = runAfter(5, { outcome: { place: 2, shared: false, players: 6, gear: 4, hearts: 1, winners: [1] } });
    const result = (help: boolean): string =>
      renderToStaticMarkup(<ResultScreen snapshot={finished} results={null} busy={false} error={null} now={0} help={help} onHelp={noop} sound={false} onSound={noop} onPractice={noop} onOpen={noop} onComment={noop} onReport={noop} />);
    expect(result(false)).toContain('aria-label="How it works"');
    expect(result(false)).not.toContain('role="dialog"');
    expect(result(true)).toContain('role="dialog"');
    expect(result(true)).toContain('<div class="fc-under" inert="">');
  });
});

describe('the sound button', () => {
  it('is on the result screen as well, so it can be found after a run', () => {
    const finished = runAfter(5, { outcome: { place: 2, shared: false, players: 6, gear: 4, hearts: 1, winners: [1] } });
    const result = (sound: boolean): string =>
      renderToStaticMarkup(
        <ResultScreen snapshot={finished} results={null} busy={false} error={null} now={0} help={false} onHelp={noop} sound={sound} onSound={noop} onPractice={noop} onOpen={noop} onComment={noop} onReport={noop} />,
      );
    expect(result(false)).toMatch(/aria-label="Sound" aria-pressed="false"/);
    expect(result(true)).toMatch(/aria-label="Sound" aria-pressed="true"/);
  });

  it('keeps one name and reports whether it is on', () => {
    const off = game(runAfter(1));
    expect(off).toMatch(/aria-label="Sound" aria-pressed="false"/);
    const on = game(runAfter(1), null, { sound: true });
    expect(on).toMatch(/aria-label="Sound" aria-pressed="true"/);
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
    today: null,
    commented: false,
    commentUrl: null,
  };
  const now = Date.parse('2026-12-04T17:48:00Z');
  const screen = (snapshot: RunSnapshot, loaded: ResultsView | null, error: string | null = null): string =>
    renderToStaticMarkup(<ResultScreen snapshot={snapshot} results={loaded} busy={false} error={error} now={now} help={false} onHelp={noop} sound={false} onSound={noop} onPractice={noop} onOpen={noop} onComment={noop} onReport={noop} />);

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
    expect(markup).toContain('aria-label="Yours: your route"');
    expect(markup).toContain('aria-label="Landed: where everyone landed"');
    expect(count(markup, 'class="fc-stop')).toBeGreaterThan(0);
    expect(screen(finished, { ...results, landings: null })).not.toContain('where everyone landed');
  });

  it('offers the winner\'s route only when someone else won', () => {
    const stops = [10, 11, 18, 17, finished.board.lastSquare].map((cell, round) => ({ cell, gear: round * 2 }));
    const beaten = { ...finished, winner: { seat: 1, stops } };
    expect(screen(finished, results)).not.toContain('winner&#x27;s route');
    const markup = screen(beaten, results);
    expect(markup).toContain('aria-label="Yours: your route"');
    expect(markup).toContain('aria-label="Winner: the winner&#x27;s route"');
    expect(markup).toContain('aria-label="Landed: where everyone landed"');
    expect(count(markup, 'class="fc-view"') + count(markup, 'class="fc-view on"')).toBe(3);
  });

  it('shows no switch when the route is the only view', () => {
    expect(screen(finished, { ...results, landings: null })).not.toContain('fc-views');
    expect(screen(finished, null)).not.toContain('fc-views');
  });

  it('draws the winner\'s stops in ink and names the winner', () => {
    const stops = [10, 11, 18, 17, finished.board.lastSquare].map((cell, round) => ({ cell, gear: round * 2 }));
    const beaten = { ...finished, winner: { seat: 1, stops } };
    const markup = renderToStaticMarkup(<ResultReview snapshot={beaten} landings={results.landings} view="winner" onView={noop} />);
    expect(count(markup, 'class="fc-stop rival"')).toBe(5);
    expect(count(markup, 'class="fc-leg rival"')).toBeGreaterThanOrEqual(3);
    expect(markup).toContain('<p class="fc-small fc-winner-line">Match winner: ann</p>');
    expect(markup).toContain('8 gear');
    const landed = renderToStaticMarkup(<ResultReview snapshot={beaten} landings={results.landings} view="landings" onView={noop} />);
    expect(landed).toContain('busiest');
    expect(landed).not.toContain('fc-stop');
  });

  it('lists the leaderboard with the player marked, the streak and the next island', () => {
    const markup = screen(finished, results);
    expect(markup).toContain('3 played');
    expect(markup).toContain('1st · 9 gear · 2 hearts');
    expect(count(markup, 'fc-row mine')).toBe(1);
    expect(markup).toContain('Streak: 3 days.');
    expect(markup).toContain('Next island in 6h 12m.');
    expect(markup).toContain('Play again (practice)');
  });

  it('still shows the result when the leaderboard could not be loaded', () => {
    const markup = screen(finished, null);
    expect(markup).toContain('2nd');
    expect(count(markup, 'class="fc-stop')).toBeGreaterThan(0);
    expect(markup).not.toContain('played');
  });

  it('keeps a joint place on one line by setting the word small', () => {
    const markup = screen({ ...finished, outcome: { ...finished.outcome!, shared: true, place: 18 } }, results);
    expect(markup).toContain('<span class="fc-cap">Joint</span>');
    expect(markup).toContain('<span>18th</span>');
  });

  it('never lists more than five leaderboard rows, the player included', () => {
    const long: ResultsView = {
      ...results,
      leaderboard: ['ann', 'bob', 'cat', 'dan', 'eve', 'fay'].map((name, index) => row(name, index + 1, 9 - index)),
      yours: { ...row('you', 9, 1), route: [10, 10, 10, 10], rank: 9 },
    };
    const markup = screen(finished, long);
    expect(count(markup, 'class="fc-row"') + count(markup, 'class="fc-row mine"')).toBe(5);
    expect(count(markup, 'class="fc-row mine"')).toBe(1);
    expect(markup).not.toContain('>eve<');
  });

  it('points to today\'s island from an older one, in place of the countdown', () => {
    const today = { number: 7, name: 'Gull Reach', url: 'https://example.test/seven' };
    const markup = screen(finished, { ...results, today });
    expect(markup).toContain('Today&#x27;s island: #7 Gull Reach');
    expect(markup).not.toContain('Next island in');
    expect(markup).toContain('Streak: 3 days.');
    expect(screen(finished, results)).not.toContain('Today&#x27;s island');
  });

  it('offers to post an official result as a comment, once', () => {
    const fresh = screen(finished, results);
    expect(fresh).toContain('Post result as comment');
    expect(fresh).not.toContain('Posted to the comments');
    const posted = screen(finished, { ...results, commented: true });
    expect(posted).toContain('Posted to the comments');
    expect(posted).not.toContain('Post result as comment');
    expect(posted).toMatch(/<button[^>]*disabled=""[^>]*>Posted to the comments/);
  });

  it('keeps each button\'s own name while something is in progress', () => {
    const markup = renderToStaticMarkup(<ResultScreen snapshot={finished} results={results} busy error={null} now={now} help={false} onHelp={noop} sound={false} onSound={noop} onPractice={noop} onOpen={noop} onComment={noop} onReport={noop} />);
    expect(markup).toContain('Play again (practice)');
    expect(markup).toContain('Post result as comment');
    expect(markup).not.toContain('Working');
  });

  it('opens the comment once its address is known', () => {
    const linked = screen(finished, { ...results, commented: true, commentUrl: 'https://reddit.test/c1' });
    expect(linked).toContain('See your comment');
    expect(linked).not.toContain('Posted to the comments');
    expect(linked).not.toMatch(/<button[^>]*disabled=""[^>]*>See your comment/);
  });

  it('does not offer a comment for a practice run or without the leaderboard', () => {
    expect(screen({ ...finished, practice: true }, results)).not.toContain('Post result as comment');
    expect(screen(finished, null)).not.toContain('Post result as comment');
    expect(screen(finished, { ...results, yours: null })).not.toContain('Post result as comment');
  });

  it('says so when a practice run could not be started', () => {
    expect(screen(finished, results, 'Something went wrong. Try again.')).toContain('Something went wrong. Try again.');
  });

  it('labels a practice run and offers another', () => {
    const markup = screen({ ...finished, practice: true }, results);
    expect(markup).toContain('Heavy drop · Practice');
    expect(screen(finished, results)).not.toContain('Practice');
    expect(markup).toContain('Play again (practice)');
  });
});

describe('start card', () => {
  const card = (overrides: Partial<StartCard> = {}): StartCard => ({
    island: { id: '2026-12-04', number: 4, name: 'Stone Strand', twist: 'heavy-drop', lastSquare: 18, hearts: 2 },
    played: 17,
    loggedIn: true,
    yours: null,
    inProgress: false,
    yesterday: { username: 'drift_marlow', gear: 14 },
    streak: 3,
    today: null,
    ...overrides,
  });
  const start = (shown: StartCard | null, error: string | null = null): string => renderToStaticMarkup(<StartCardView card={shown} error={error} onPlay={noop} onToday={noop} />);

  it('introduces the island, its twist and who has played', () => {
    const markup = start(card());
    expect(markup).toContain('Final Circle');
    expect(markup).toContain('Island 4');
    expect(markup).toContain('Stone Strand');
    expect(markup).toContain('Heavy drop');
    expect(markup).toContain('The last crate is worth 8.');
    expect(markup).toContain('17');
    expect(markup).toContain('drift_marlow');
    expect(markup).toContain('won the previous island with 14 gear');
    expect(markup).toContain('Five rounds, about a minute.');
    expect(markup).toContain('3 days');
    expect(markup).toContain('Play this island');
  });

  it('says what the game is in one line, until the visitor has played', () => {
    const pitch = 'Land, move three times, and reach the last square with the most gear. 23 others are trying to do the same.';
    expect(start(card())).toContain(pitch);
    expect(start(card({ loggedIn: false }))).toContain(pitch);
    expect(start(card({ inProgress: true }))).toContain(pitch);
    expect(start(card({ yours: { username: 'you', place: 2, shared: false, gear: 9, hearts: 1, late: false } }))).not.toContain(pitch);
  });

  it('leaves out what it does not know', () => {
    const markup = start(card({ played: 0, yesterday: null, streak: 1 }));
    expect(markup).toContain('Be the first to land');
    expect(markup).not.toContain('won the previous island');
    expect(markup).not.toContain('your streak');
  });

  it('offers the right next step to each visitor', () => {
    expect(start(card({ loggedIn: false }))).toContain('Log in to play');
    expect(start(card({ inProgress: true }))).toContain('Resume your run');
    const done = start(card({ yours: { username: 'you', place: 2, shared: true, gear: 9, hearts: 1, late: false } }));
    expect(done).toContain('See your result');
    expect(done).toContain('You finished joint 2nd with 9 gear.');
  });

  it('draws the island itself, with the last square where it really is', () => {
    const markup = start(card());
    expect(count(markup, 'fc-ring')).toBeGreaterThan(6);
    expect(markup).toContain(`left:${centre(18).x}%;top:${centre(18).y}%`);
    expect(count(start(null), 'fc-ring')).toBe(0);
  });

  it('points to today\'s island from an older post, in place of the footnote', () => {
    const markup = start(card({ today: { number: 7, name: 'Gull Reach', url: 'https://example.test/seven' } }));
    expect(markup).toContain('Today&#x27;s island: #7 Gull Reach');
    expect(markup).not.toContain('Five rounds, about a minute.');
    expect(start(card())).not.toContain('Today&#x27;s island');
  });

  it('says so while loading and when the island cannot be loaded', () => {
    expect(start(null)).toContain('Loading');
    expect(start(null, 'The island could not be loaded.')).toContain('The island could not be loaded.');
  });
});
