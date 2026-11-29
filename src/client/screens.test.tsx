import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { RunSnapshot } from '../shared/protocol';
import { GameScreen } from './components/GameScreen';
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
