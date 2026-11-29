import { beforeEach, describe, expect, it } from 'vitest';
import { closesAt, dailyIsland, keyedWith } from './daily';
import { MemoryStore } from './memoryStore';
import { GameService, RunStateError } from './service';
import { resultComment } from './comment';
import { DAY1, DAY2, during, greedy, playOut, reckless, session } from './serviceTesting';
import { boardScore, type RouteRecord } from './store';

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

let store: MemoryStore;
let service: GameService;
beforeEach(() => {
  store = new MemoryStore();
  service = new GameService(store, 'test-secret');
});

async function playMany(count: number): Promise<void> {
  for (let n = 0; n < count; n++) await playOut(service, session(`p${n}`, during(DAY1, 1) + n), DAY1, greedy);
}

function lateRoute(overrides: Partial<RouteRecord> = {}): RouteRecord {
  return { userId: 't2_late', username: 'late', route: [24, 24, 24, 24, 24], place: 1, shared: false, gear: 99, hearts: 2, finishedAt: closesAt(DAY1) + 5, late: true, ...overrides };
}

describe('results', () => {
  it('shows the leaderboard but not the landings to someone who has not played', async () => {
    await playMany(3);
    const results = await service.results(session('newcomer'), DAY1);
    expect(results.island).toEqual({ id: DAY1, number: 1, name: dailyIsland(keyedWith('test-secret'), DAY1).name, twist: 'none', lastSquare: dailyIsland(keyedWith('test-secret'), DAY1).island.lastSquare, hearts: 2 });
    expect(results.played).toBe(3);
    expect(results.leaderboard).toHaveLength(3);
    expect(results.yours).toBeNull();
    expect(results.landings).toBeNull();
    expect(results.winner).toBeNull();
    expect(results.stats).toEqual({ streak: 0, lastPlayedOn: null, runs: 0, wins: 0 });
  });

  it('shows a player their own route and where everyone landed once they have played', async () => {
    await playMany(4);
    const results = await service.results(session('p2'), DAY1);
    expect(results.yours?.userId).toBe('t2_p2');
    expect(results.yours?.route.length).toBeGreaterThan(0);
    expect(results.landings).toHaveLength(49);
    expect(sum(results.landings!)).toBe(4);
    expect(results.stats.runs).toBe(1);
  });

  it('never exposes another player\'s route squares', async () => {
    await playMany(4);
    const results = await service.results(session('p2'), DAY1);
    expect(results.leaderboard.every(entry => entry.route.length === 0)).toBe(true);
  });

  it('lists at most 20 entries, best first', async () => {
    await playMany(25);
    const board = (await service.results(session('p0'), DAY1)).leaderboard;
    expect(board).toHaveLength(20);
    const scores = board.map(boardScore);
    expect(scores).toEqual([...scores].sort((a, b) => a - b));
    expect((await service.results(session('p0'), DAY1)).played).toBe(25);
  });

  it('refuses an island whose day has not started', async () => {
    await expect(service.results(session('ann', during(DAY1)), '2026-12-02')).rejects.toThrow(RunStateError);
  });
});

describe('closeIsland', () => {
  it('refuses to close an island before its day has ended', async () => {
    await playMany(2);
    await expect(service.closeIsland(DAY1, closesAt(DAY1) - 1)).rejects.toThrow(RunStateError);
    expect(await store.getWinner(DAY1)).toBeNull();
  });

  it('records the best on-time route as the winner, once', async () => {
    await playMany(5);
    const best = (await store.leaderboard(DAY1, 1))[0]!;
    const winner = await service.closeIsland(DAY1, closesAt(DAY1));
    expect(winner?.userId).toBe(best.userId);
    await playOut(service, session('straggler', closesAt(DAY1) + 60_000), DAY1, greedy);
    expect((await service.closeIsland(DAY1, closesAt(DAY1) + 120_000))?.userId).toBe(best.userId);
    expect((await store.getWinner(DAY1))?.userId).toBe(best.userId);
  });

  it('does not let a late route win, however good it is', async () => {
    await playMany(3);
    await store.addRoute(DAY1, lateRoute());
    expect((await store.leaderboard(DAY1, 1))[0]!.userId).toBe('t2_late');
    const winner = await service.closeIsland(DAY1, closesAt(DAY1) + 10);
    expect(winner).not.toBeNull();
    expect(winner!.userId).not.toBe('t2_late');
    expect(winner!.late).toBe(false);
  });

  it('records nothing for an island nobody finished in time, so it can be closed later', async () => {
    expect(await service.closeIsland(DAY1, closesAt(DAY1))).toBeNull();
    await store.addRoute(DAY1, lateRoute());
    expect(await service.closeIsland(DAY1, closesAt(DAY1) + 10)).toBeNull();
    expect(await store.getWinner(DAY1)).toBeNull();
  });

  it('shows the recorded winner in results once the day is closed', async () => {
    await playMany(3);
    expect((await service.results(session('p0'), DAY1)).winner).toBeNull();
    const winner = (await service.closeIsland(DAY1, closesAt(DAY1)))!;
    expect((await service.results(session('p0', closesAt(DAY1) + 1), DAY1)).winner).toEqual({ username: winner.username, gear: winner.gear });
  });
});

describe('posting a result as a comment', () => {
  let posted: string[];
  const post = async (text: string): Promise<{ id: string; url: string }> => {
    posted.push(text);
    return { id: `t1_c${posted.length}`, url: `https://reddit.test/c${posted.length}` };
  };
  beforeEach(() => {
    posted = [];
  });

  it('is refused until the official run is finished', async () => {
    await expect(service.postResult(session('ann'), DAY1, post)).rejects.toThrow(RunStateError);
    await service.open(session('ann'), DAY1);
    await expect(service.postResult(session('ann'), DAY1, post)).rejects.toThrow('Finish your official run before posting your result.');
    expect(posted).toEqual([]);
    expect(await store.hasCommented(DAY1, 't2_ann')).toBe(false);
  });

  it('posts the sentence built from the stored result', async () => {
    const finished = await playOut(service, session('ann'), DAY1, greedy);
    const outcome = finished.outcome!;
    await service.postResult(session('ann'), DAY1, post);
    expect(posted).toHaveLength(1);
    expect(posted[0]).toContain('**ann** ');
    expect(posted[0]).toContain(`Island 1, ${finished.island.name}`);
    expect(posted[0]).toContain(`${outcome.gear} gear`);
    expect(posted[0]).toContain(outcome.place === 1 ? 'won' : ' of 24 ');
    expect(posted[0]).not.toContain('Streak');
  });

  it('posts once, however often it is asked', async () => {
    await playOut(service, session('ann'), DAY1, greedy);
    expect((await service.resultsView(session('ann'), DAY1)).commented).toBe(false);
    const attempts = await Promise.allSettled([service.postResult(session('ann'), DAY1, post), service.postResult(session('ann'), DAY1, post)]);
    expect(attempts.filter(attempt => attempt.status === 'fulfilled')).toHaveLength(1);
    await expect(service.postResult(session('ann'), DAY1, post)).rejects.toThrow('You have already posted this result.');
    expect(posted).toHaveLength(1);
    expect((await service.resultsView(session('ann'), DAY1)).commented).toBe(true);
  });

  it('remembers where the comment is, so the player can open it', async () => {
    await playOut(service, session('ann'), DAY1, greedy);
    expect((await service.resultsView(session('ann'), DAY1)).commentUrl).toBeNull();
    expect(await service.postResult(session('ann'), DAY1, post)).toBe('https://reddit.test/c1');
    expect((await service.resultsView(session('ann'), DAY1)).commentUrl).toBe('https://reddit.test/c1');
    expect((await service.resultsView(session('bob'), DAY1)).commentUrl).toBeNull();
  });

  it('forgets the comment when Reddit says it was deleted, so it can be posted again', async () => {
    await playOut(service, session('ann'), DAY1, greedy);
    await service.postResult(session('ann'), DAY1, post);
    await store.removeComment('t1_c1', 't3_post');
    expect(await service.resultsView(session('ann'), DAY1)).toMatchObject({ commented: false, commentUrl: null });
    await service.postResult(session('ann'), DAY1, post);
    expect(posted).toHaveLength(2);
  });

  it('keeps the comment as posted when its address cannot be stored', async () => {
    class NoUrl extends MemoryStore {
      override async setComment(): Promise<void> {
        throw new Error('storage hiccup');
      }
    }
    const flaky = new GameService(new NoUrl(), 'test-secret');
    await playOut(flaky, session('ann'), DAY1, greedy);
    expect(await flaky.postResult(session('ann'), DAY1, post)).toBe('https://reddit.test/c1');
    expect(await flaky.resultsView(session('ann'), DAY1)).toMatchObject({ commented: true, commentUrl: null });
  });

  it('lets the player try again when Reddit refuses the comment', async () => {
    await playOut(service, session('ann'), DAY1, greedy);
    await expect(service.postResult(session('ann'), DAY1, async () => { throw new Error('reddit is down'); })).rejects.toThrow('reddit is down');
    expect((await service.resultsView(session('ann'), DAY1)).commented).toBe(false);
    await service.postResult(session('ann'), DAY1, post);
    expect(posted).toHaveLength(1);
  });

  it('posts the official result, never a practice run', async () => {
    const official = await playOut(service, session('ann'), DAY1, greedy);
    const practice = await playOut(service, session('ann', during(DAY1, 2)), DAY1, reckless, true);
    expect(practice.outcome).not.toEqual(official.outcome);
    await service.postResult(session('ann'), DAY1, post);
    const { place, shared, players, gear, hearts } = official.outcome!;
    expect(posted).toEqual([resultComment({ username: 'ann', island: official.island, place, shared, players, gear, hearts, streak: 1 })]);
    expect((await service.resultsView(session('newcomer'), DAY1)).commented).toBe(false);
  });

  it('adds the streak the player holds when they post', async () => {
    await playOut(service, session('ann', during(DAY1)), DAY1, greedy);
    await playOut(service, session('ann', during(DAY2)), DAY2, greedy);
    await service.postResult(session('ann', during(DAY2)), DAY2, post);
    expect(posted[0]).toMatch(/ Streak: 2 days\.$/);
  });

  it('reports why the comment failed even when the claim cannot be given back', async () => {
    class Stuck extends MemoryStore {
      override async releaseComment(): Promise<void> {
        throw new Error('storage hiccup');
      }
    }
    const stuck = new GameService(new Stuck(), 'test-secret');
    await playOut(stuck, session('ann'), DAY1, greedy);
    await expect(stuck.postResult(session('ann'), DAY1, async () => { throw new Error('reddit is down'); })).rejects.toThrow('reddit is down');
  });
});
