import { describe, expect, it } from 'vitest';
import { makeRng, pick } from '../../shared/engine/rng';
import { closesAt } from './daily';
import { MemoryStore } from './memoryStore';
import { GameService, type RunOutcome, type RunSnapshot } from './service';
import { during, session } from './serviceTesting';
import { boardScore } from './store';

const ISLAND = '2026-12-03';
const PLAYERS = 30;

describe('a whole day on one island', () => {
  it('lets 30 players finish without leaking anything or changing each other\'s results', async () => {
    const started = Date.now();
    const store = new MemoryStore();
    const service = new GameService(store, 'day-secret');
    const rng = makeRng(2026);
    const snapshots: RunSnapshot[] = [];
    const outcomes: RunOutcome[] = [];
    const openings: RunSnapshot[] = [];

    for (let n = 0; n < PLAYERS; n++) {
      const who = session(`player${n}`, during(ISLAND, 1) + n * 60_000);
      let snapshot = await service.open(who, ISLAND);
      openings.push(snapshot);
      snapshots.push(snapshot);
      while (!snapshot.outcome) {
        snapshot = await service.move(who, ISLAND, snapshot.board.round, pick(rng, snapshot.board.legal));
        snapshots.push(snapshot);
      }
      outcomes.push(snapshot.outcome);
    }

    // Everyone finished and was recorded.
    expect(outcomes).toHaveLength(PLAYERS);
    expect(await store.routeCount(ISLAND)).toBe(PLAYERS);
    expect((await store.landings(ISLAND)).reduce((total, count) => total + count, 0)).toBe(PLAYERS);
    expect(snapshots[0]!.island.twist).toBe('heavy-drop');

    // Real players replace house players as routes build up, and nobody meets themselves.
    expect(openings[0]!.seats.slice(1).every(seat => seat.house)).toBe(true);
    openings.forEach((opening, n) => {
      const opponents = opening.seats.slice(1);
      expect(opponents.filter(seat => !seat.house)).toHaveLength(Math.min(n, 23));
      expect(opponents.some(seat => seat.name === `player${n}`)).toBe(false);
      expect(new Set(opening.seats.map(seat => seat.name)).size).toBe(opening.seats.length);
    });

    // Nothing secret is ever sent.
    for (const snapshot of snapshots) {
      const text = JSON.stringify(snapshot);
      for (const secret of ['seed', 'crateSeed', '"route"', 'persona']) expect(text).not.toContain(secret);
      expect(snapshot.board.crates.every(crate => crate.round <= snapshot.board.round + 1)).toBe(true);
    }

    // The leaderboard is ordered and led by the best place anyone reached.
    const board = await store.leaderboard(ISLAND, PLAYERS);
    const scores = board.map(boardScore);
    expect(scores).toEqual([...scores].sort((a, b) => a - b));
    expect(board[0]!.place).toBe(Math.min(...outcomes.map(outcome => outcome.place)));

    // Later players never change what earlier players were shown.
    for (const n of [0, 7, 23]) {
      const again = await service.open(session(`player${n}`, during(ISLAND, 20)), ISLAND);
      expect(again.outcome).toEqual(outcomes[n]);
    }

    // The day closes with a winner from the leaderboard.
    const winner = await service.closeIsland(ISLAND, closesAt(ISLAND));
    expect(board.map(entry => entry.userId)).toContain(winner?.userId);
    expect(winner?.userId).toBe(board[0]!.userId);

    expect(Date.now() - started).toBeLessThan(5000);
  });
});
