import { beforeEach, describe, expect, it } from 'vitest';
import { closesAt, dailyIsland, keyedWith } from './daily';
import { MemoryStore } from './memoryStore';
import { GameService, RunStateError } from './service';
import { DAY1, DAY2, DAY4, during, greedy, playOut, session } from './serviceTesting';

let store: MemoryStore;
let service: GameService;
beforeEach(() => {
  store = new MemoryStore();
  service = new GameService(store, 'test-secret');
});

describe('card', () => {
  it('shows a logged-out visitor the island without creating anything', async () => {
    await playOut(service, session('ann'), DAY1, greedy);
    const card = await service.card(DAY1, during(DAY1), null);
    expect(card).toMatchObject({ loggedIn: false, yours: null, inProgress: false, streak: 0, played: 1, yesterday: null });
    expect(card.island).toMatchObject({ id: DAY1, number: 1, twist: 'none' });
    expect(await store.getRun(DAY1, '', false)).toBeNull();
  });

  it('shows a player who has not started that nothing is in progress', async () => {
    const card = await service.card(DAY1, during(DAY1), 't2_ann');
    expect(card).toMatchObject({ loggedIn: true, yours: null, inProgress: false });
    expect(await store.getRun(DAY1, 't2_ann', false)).toBeNull();
  });

  it('shows a run in progress', async () => {
    await service.open(session('ann'), DAY1);
    expect(await service.card(DAY1, during(DAY1), 't2_ann')).toMatchObject({ inProgress: true, yours: null });
  });

  it('shows a finished player their result without their route or id', async () => {
    const finished = await playOut(service, session('ann'), DAY1, greedy);
    const card = await service.card(DAY1, during(DAY1), 't2_ann');
    expect(card.inProgress).toBe(false);
    expect(card.yours).toEqual({ username: 'ann', place: finished.outcome!.place, shared: finished.outcome!.shared, gear: finished.outcome!.gear, hearts: finished.outcome!.hearts, late: false });
  });

  it('shows the day before\'s winner once that day is closed', async () => {
    await playOut(service, session('ann', during(DAY1)), DAY1, greedy);
    expect((await service.card(DAY2, during(DAY2), null)).yesterday).toBeNull();
    const winner = (await service.closeIsland(DAY1, closesAt(DAY1)))!;
    expect((await service.card(DAY2, during(DAY2), null)).yesterday).toEqual({ username: winner.username, gear: winner.gear });
  });

  it('shows a streak only while it is still alive', async () => {
    await playOut(service, session('ann', during(DAY1)), DAY1);
    await playOut(service, session('ann', during(DAY2)), DAY2);
    expect((await service.card(DAY2, during(DAY2, 20), 't2_ann')).streak).toBe(2);
    expect((await service.card('2026-12-03', during('2026-12-03'), 't2_ann')).streak).toBe(2);
    expect((await service.card(DAY4, during(DAY4), 't2_ann')).streak).toBe(0);
  });

  it('refuses an island whose day has not started', async () => {
    await expect(service.card(DAY2, during(DAY1), null)).rejects.toThrow(RunStateError);
  });

  it('never carries a user id', async () => {
    await playOut(service, session('ann'), DAY1, greedy);
    await service.closeIsland(DAY1, closesAt(DAY1));
    const text = JSON.stringify([await service.card(DAY1, during(DAY1), 't2_ann'), await service.card(DAY2, during(DAY2), 't2_ann')]);
    expect(text).not.toContain('t2_');
    expect(text).not.toContain('userId');
  });
});

describe('resultsView', () => {
  it('lists rows without ids or routes, and gives the player their own route and rank', async () => {
    for (let n = 0; n < 5; n++) await playOut(service, session(`p${n}`, during(DAY1, 1) + n), DAY1, greedy);
    const view = await service.resultsView(session('p3'), DAY1);
    expect(view.played).toBe(5);
    expect(view.leaderboard).toHaveLength(5);
    for (const row of view.leaderboard) expect(Object.keys(row).sort()).toEqual(['gear', 'hearts', 'late', 'place', 'shared', 'username']);
    const rank = view.leaderboard.findIndex(row => row.username === 'p3') + 1;
    expect(view.yours).toMatchObject({ username: 'p3', rank });
    expect(view.yours!.route.length).toBeGreaterThan(0);
    expect(view.landings).toHaveLength(49);
    expect(Object.keys(view.stats).sort()).toEqual(['runs', 'streak', 'wins']);
    expect(view.stats.runs).toBe(1);
  });

  it('shows no landings and no entry to someone who has not played', async () => {
    await playOut(service, session('ann'), DAY1, greedy);
    const view = await service.resultsView(session('bob'), DAY1);
    expect(view.yours).toBeNull();
    expect(view.landings).toBeNull();
    expect(view.leaderboard).toHaveLength(1);
  });

  it('never carries a user id', async () => {
    for (let n = 0; n < 3; n++) await playOut(service, session(`p${n}`, during(DAY1, 1) + n), DAY1, greedy);
    const text = JSON.stringify(await service.resultsView(session('p1'), DAY1));
    expect(text).not.toContain('t2_');
    expect(text).not.toContain('userId');
  });
});

describe('the link to today\'s island', () => {
  const name2 = dailyIsland(keyedWith('test-secret'), DAY2).name;

  it('is absent on today\'s own island', async () => {
    await store.setIslandPost(DAY2, 't3_two');
    expect((await service.card(DAY2, during(DAY2), null)).today).toBeNull();
  });

  it('is absent on an old island until today has a post', async () => {
    await playOut(service, session('ann'), DAY1, greedy);
    expect((await service.card(DAY1, during(DAY2, 0), null)).today).toBeNull();
    expect((await service.resultsView(session('ann', during(DAY2, 0)), DAY1)).today).toBeNull();
  });

  it('gives today\'s number, name and address on an old island', async () => {
    await playOut(service, session('ann'), DAY1, greedy);
    await store.setIslandPost(DAY2, 't3_two');
    const link = { number: 2, name: name2, url: 'https://www.reddit.com/comments/two/' };
    expect((await service.card(DAY1, during(DAY2), null)).today).toEqual(link);
    expect((await service.card(DAY1, during(DAY2), 't2_ann')).today).toEqual(link);
    expect((await service.resultsView(session('ann', during(DAY2)), DAY1)).today).toEqual(link);
  });

  it('builds the address with the function it was given', async () => {
    const local = new GameService(store, 'test-secret', postId => `local:${postId}`);
    await local.card(DAY1, during(DAY1), null);
    await store.setIslandPost(DAY2, 't3_two');
    expect((await local.card(DAY1, during(DAY2), null)).today?.url).toBe('local:t3_two');
  });
});
