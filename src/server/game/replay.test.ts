import { describe, expect, it } from 'vitest';
import { CELL_COUNT, distance, type Cell } from '../../shared/engine/grid';
import { IllegalMoveError, isStanding, legalMoves } from '../../shared/engine/match';
import { flatIsland, smallConfig } from '../../shared/engine/testing';
import { dailyIsland, keyedWith, type DailyIsland } from './daily';
import { buildSeats } from './lobby';
import { replay, runKey } from './replay';
import type { RunRecord, Seat } from './store';

const keyed = keyedWith('test-secret');
const daily = dailyIsland(keyed, '2026-12-01');
const last = daily.island.lastSquare;
const beside = last - 1;
const far = Array.from({ length: CELL_COUNT }, (_, cell) => cell).find(cell => distance(cell, last) >= 3) as Cell;

function run(seats: Seat[], choices: Cell[], overrides: Partial<RunRecord> = {}): RunRecord {
  return { islandId: daily.id, userId: 't2_me', username: 'me', practice: false, seats, choices, finished: false, startedAt: 1000, finishedAt: null, outcome: null, ...overrides };
}

const route = (squares: Cell[]): Seat => ({ kind: 'route', username: 'ann', route: squares });
const house: Seat = { kind: 'house', name: 'House Heron', persona: 'steady' };
const fullLobby = () => buildSeats([], 24, 't2_me', keyed);

describe('runKey', () => {
  it('names a run by island, user, kind and start time', () => {
    expect(runKey(run([{ kind: 'you' }], []))).toBe('2026-12-01:t2_me:official:1000');
    expect(runKey(run([{ kind: 'you' }], [], { practice: true, startedAt: 7 }))).toBe('2026-12-01:t2_me:practice:7');
  });
});

describe('replay', () => {
  it('starts with a fresh match and nothing resolved', () => {
    const { states, results } = replay(run([{ kind: 'you' }, house], []), daily, keyed);
    expect(states).toHaveLength(1);
    expect(states[0]!.round).toBe(0);
    expect(results).toEqual([]);
  });

  it('plays a match with as many players as the run has seats', () => {
    expect(replay(run([{ kind: 'you' }, house, house], []), daily, keyed).states[0]!.config.players).toBe(3);
    expect(replay(run(fullLobby(), []), daily, keyed).states[0]!.config.players).toBe(24);
  });

  it('resolves a round once the player has chosen, moving every seat', () => {
    const { states, results } = replay(run(fullLobby(), [last]), daily, keyed);
    expect(results).toHaveLength(1);
    expect(states).toHaveLength(2);
    expect(states[1]!.position.every(cell => cell >= 0)).toBe(true);
    expect(states[1]!.position[0]).toBe(last);
  });

  it('puts a recorded route on its recorded squares', () => {
    const { states } = replay(run([{ kind: 'you' }, route([beside, last, last, last, last])], [last, last]), daily, keyed);
    expect(states[1]!.position[1]).toBe(beside);
    expect(states[2]!.position[1]).toBe(last);
  });

  it('keeps a recorded route moving legally after its squares run out', () => {
    const { states } = replay(run([{ kind: 'you' }, route([last, last])], [last, last, last]), daily, keyed);
    expect(states).toHaveLength(4);
    expect(isStanding(states[3]!, 1)).toBe(true);
    expect(legalMoves(states[2]!, 1)).toContain(states[3]!.position[1]);
  });

  it('replaces a recorded square that is not legal with a legal one', () => {
    const { states } = replay(run([{ kind: 'you' }, route([last, far])], [last, last]), daily, keyed);
    expect(states[2]!.position[1]).not.toBe(far);
    expect(legalMoves(states[1]!, 1)).toContain(states[2]!.position[1]);
  });

  it('gives the same match every time it replays the same run', () => {
    const record = run(fullLobby(), [last, last, last]);
    expect(replay(record, daily, keyed)).toEqual(replay(record, daily, keyed));
  });

  it('lands the house players differently in a run started at another time', () => {
    const first = replay(run(fullLobby(), [last]), daily, keyed).states[1]!.position;
    const second = replay(run(fullLobby(), [last], { startedAt: 2000 }), daily, keyed).states[1]!.position;
    expect(second).not.toEqual(first);
  });

  it('throws when the player\'s choice is not legal', () => {
    expect(() => replay(run([{ kind: 'you' }, house], [last, far]), daily, keyed)).toThrow(IllegalMoveError);
  });

  it('stops and waits for the player while they are still standing', () => {
    const { states, results } = replay(run([{ kind: 'you' }, route([beside, beside, beside, last, last])], [last, last]), daily, keyed);
    expect(results).toHaveLength(2);
    expect(states[states.length - 1]!.round).toBe(2);
    expect(isStanding(states[2]!, 0)).toBe(true);
  });

  it('finishes the match when the player has made every choice', () => {
    const { states } = replay(run([{ kind: 'you' }, route([beside, beside, beside, last, last])], [last, last, last, last, last]), daily, keyed);
    expect(states[states.length - 1]!.round).toBe(5);
  });

  it('plays the rest of the match without the player once they are out', () => {
    const tiny: DailyIsland = { id: '2026-12-01', number: 1, name: 'Test Isle', twist: 'none', config: smallConfig(2, { hearts: 1 }), island: flatIsland({ 16: 2 }) };
    const { states, results } = replay(run([{ kind: 'you' }, route([16, 17, 17, 24, 24])], [18, 17]), tiny, keyed);
    expect(states[2]!.outRound[0]).toBe(1);
    expect(results).toHaveLength(5);
    expect(states[states.length - 1]!.round).toBe(5);
    expect(isStanding(states[states.length - 1]!, 1)).toBe(true);
  });
});
