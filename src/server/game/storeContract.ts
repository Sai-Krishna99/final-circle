import { beforeEach, describe, expect, it } from 'vitest';
import { configFor } from '../../shared/engine/config';
import { boardScore, type GameStore, type RouteRecord, type RunRecord } from './store';

const ISLAND = '2026-12-01';

function run(overrides: Partial<RunRecord> = {}): RunRecord {
  return {
    islandId: ISLAND,
    userId: 't2_ann',
    username: 'ann',
    practice: false,
    seats: [{ kind: 'you' }, { kind: 'house', name: 'House Heron', persona: 'steady' }],
    choices: [16],
    finished: false,
    startedAt: 1000,
    finishedAt: null,
    outcome: null,
    ...overrides,
  };
}

function route(userId: string, overrides: Partial<RouteRecord> = {}): RouteRecord {
  return { userId, username: userId.slice(3), route: [16, 17, 17, 24, 24], place: 5, shared: false, gear: 3, hearts: 2, finishedAt: 1000, late: false, ...overrides };
}

/** The behaviour every GameStore must have. Run it against each implementation. */
export function describeStore(name: string, make: () => GameStore): void {
  describe(`${name}: GameStore contract`, () => {
    let store: GameStore;
    beforeEach(() => {
      store = make();
    });

    it('returns null for a run that was never saved', async () => {
      expect(await store.getRun(ISLAND, 't2_ann', false)).toBeNull();
    });

    it('returns a created run, keeping official and practice runs apart', async () => {
      expect(await store.createRun(run())).toBe(true);
      expect(await store.createRun(run({ practice: true, choices: [30], startedAt: 2000 }))).toBe(true);
      expect(await store.getRun(ISLAND, 't2_ann', false)).toEqual(run());
      expect((await store.getRun(ISLAND, 't2_ann', true))?.choices).toEqual([30]);
      expect(await store.getRun(ISLAND, 't2_bob', false)).toBeNull();
      expect(await store.getRun('2026-12-02', 't2_ann', false)).toBeNull();
    });

    it('hands out copies, so changing a returned run does not change the stored one', async () => {
      await store.createRun(run());
      const loaded = await store.getRun(ISLAND, 't2_ann', false);
      loaded!.choices.push(99);
      expect((await store.getRun(ISLAND, 't2_ann', false))?.choices).toEqual([16]);
    });

    it('creates a run only once, keeping the first lobby', async () => {
      expect(await store.createRun(run({ startedAt: 1000 }))).toBe(true);
      expect(await store.createRun(run({ startedAt: 2000 }))).toBe(false);
      expect((await store.getRun(ISLAND, 't2_ann', false))?.startedAt).toBe(1000);
    });

    it('replaces a practice run only once it is finished', async () => {
      await store.createRun(run({ practice: true, startedAt: 1000, choices: [] }));
      expect(await store.createRun(run({ practice: true, startedAt: 2000, choices: [] }))).toBe(false);
      expect(await store.saveRun(run({ practice: true, startedAt: 1000, choices: [16], finished: true, finishedAt: 1500 }), 0)).toBe(true);
      expect(await store.createRun(run({ practice: true, startedAt: 3000, choices: [] }))).toBe(true);
      expect((await store.getRun(ISLAND, 't2_ann', true))?.startedAt).toBe(3000);
    });

    it('never replaces a finished official run', async () => {
      await store.createRun(run({ choices: [] }));
      await store.saveRun(run({ choices: [16], finished: true, finishedAt: 1500 }), 0);
      expect(await store.createRun(run({ startedAt: 9000, choices: [] }))).toBe(false);
    });

    it('saves a move only onto the run and round it was made for', async () => {
      expect(await store.saveRun(run({ choices: [16] }), 0)).toBe(false);
      await store.createRun(run({ choices: [] }));
      expect(await store.saveRun(run({ choices: [16] }), 0)).toBe(true);
      expect(await store.saveRun(run({ choices: [30] }), 0)).toBe(false);
      expect(await store.saveRun(run({ choices: [16, 17], startedAt: 4444 }), 1)).toBe(false);
      expect((await store.getRun(ISLAND, 't2_ann', false))?.choices).toEqual([16]);
      expect(await store.saveRun(run({ choices: [16, 17] }), 1)).toBe(true);
    });

    it('keeps the first route a user records on an island', async () => {
      expect(await store.addRoute(ISLAND, route('t2_ann', { gear: 3 }))).toBe(true);
      expect(await store.addRoute(ISLAND, route('t2_ann', { gear: 9 }))).toBe(false);
      expect((await store.getRoute(ISLAND, 't2_ann'))?.gear).toBe(3);
      expect(await store.routeCount(ISLAND)).toBe(1);
      expect(await store.getRoute(ISLAND, 't2_bob')).toBeNull();
    });

    it('lists recent routes newest first, up to the limit', async () => {
      await store.addRoute(ISLAND, route('t2_ann', { finishedAt: 100 }));
      await store.addRoute(ISLAND, route('t2_bob', { finishedAt: 300 }));
      await store.addRoute(ISLAND, route('t2_cat', { finishedAt: 200 }));
      expect((await store.recentRoutes(ISLAND, 10)).map(r => r.userId)).toEqual(['t2_bob', 't2_cat', 't2_ann']);
      expect((await store.recentRoutes(ISLAND, 2)).map(r => r.userId)).toEqual(['t2_bob', 't2_cat']);
      expect(await store.routeCount(ISLAND)).toBe(3);
    });

    it('orders the leaderboard by place, then gear, then hearts, then earlier finish', async () => {
      await store.addRoute(ISLAND, route('t2_e', { place: 2, gear: 9, hearts: 2, finishedAt: 1 }));
      await store.addRoute(ISLAND, route('t2_d', { place: 1, gear: 3, hearts: 2, finishedAt: 5 }));
      await store.addRoute(ISLAND, route('t2_c', { place: 1, gear: 5, hearts: 1, finishedAt: 5 }));
      await store.addRoute(ISLAND, route('t2_b', { place: 1, gear: 5, hearts: 2, finishedAt: 9 }));
      await store.addRoute(ISLAND, route('t2_a', { place: 1, gear: 5, hearts: 2, finishedAt: 4 }));
      expect((await store.leaderboard(ISLAND, 10)).map(r => r.userId)).toEqual(['t2_a', 't2_b', 't2_c', 't2_d', 't2_e']);
      expect((await store.leaderboard(ISLAND, 2)).map(r => r.userId)).toEqual(['t2_a', 't2_b']);
    });

    it('scores better results lower', () => {
      expect(boardScore(route('x', { place: 1, gear: 3 }))).toBeLessThan(boardScore(route('x', { place: 2, gear: 9 })));
      expect(boardScore(route('x', { place: 1, gear: 9 }))).toBeLessThan(boardScore(route('x', { place: 1, gear: 3 })));
      expect(boardScore(route('x', { gear: 5, hearts: 2 }))).toBeLessThan(boardScore(route('x', { gear: 5, hearts: 1 })));
    });

    it('counts each recorded route\'s landing square, once', async () => {
      expect(await store.landings(ISLAND)).toEqual(new Array(49).fill(0));
      await store.addRoute(ISLAND, route('t2_ann', { route: [16, 17] }));
      await store.addRoute(ISLAND, route('t2_bob', { route: [16, 17, 24] }));
      await store.addRoute(ISLAND, route('t2_cat', { route: [3] }));
      await store.addRoute(ISLAND, route('t2_ann', { route: [40] }));
      const landings = await store.landings(ISLAND);
      expect(landings[16]).toBe(2);
      expect(landings[3]).toBe(1);
      expect(landings[40]).toBe(0);
      expect(landings).toHaveLength(49);
    });

    it('pins an island\'s rules the first time and returns the pinned ones afterwards', async () => {
      const first = { twist: 'three-hearts' as const, config: configFor('three-hearts') };
      const second = { twist: 'fog' as const, config: configFor('fog') };
      expect(await store.pinIslandRules(ISLAND, first)).toEqual(first);
      expect(await store.pinIslandRules(ISLAND, second)).toEqual(first);
      expect(await store.pinIslandRules('2026-12-02', second)).toEqual(second);
    });

    it('starts a player with empty stats and keeps what is saved', async () => {
      expect(await store.getStats('t2_ann')).toEqual({ streak: 0, lastPlayedOn: null, runs: 0, wins: 0 });
      await store.saveStats('t2_ann', { streak: 3, lastPlayedOn: ISLAND, runs: 4, wins: 1 });
      expect(await store.getStats('t2_ann')).toEqual({ streak: 3, lastPlayedOn: ISLAND, runs: 4, wins: 1 });
      expect((await store.getStats('t2_bob')).runs).toBe(0);
    });

    it('records an island\'s winner once', async () => {
      expect(await store.getWinner(ISLAND)).toBeNull();
      expect(await store.setWinner(ISLAND, route('t2_ann'))).toBe(true);
      expect(await store.setWinner(ISLAND, route('t2_bob'))).toBe(false);
      expect((await store.getWinner(ISLAND))?.userId).toBe('t2_ann');
    });

    it('remembers which island a post shows', async () => {
      expect(await store.getPostIsland('t3_abc')).toBeNull();
      await store.setPostIsland('t3_abc', ISLAND);
      expect(await store.getPostIsland('t3_abc')).toBe(ISLAND);
    });

    it('remembers the newest post made for an island', async () => {
      expect(await store.getIslandPost(ISLAND)).toBeNull();
      await store.setIslandPost(ISLAND, 't3_one');
      await store.setIslandPost(ISLAND, 't3_two');
      expect(await store.getIslandPost(ISLAND)).toBe('t3_two');
      expect(await store.getIslandPost('2026-12-02')).toBeNull();
    });

    it('lets a result comment be claimed once per island and player, and again after a release', async () => {
      expect(await store.hasCommented(ISLAND, 't2_ann')).toBe(false);
      expect(await store.claimComment(ISLAND, 't2_ann')).toBe(true);
      expect(await store.hasCommented(ISLAND, 't2_ann')).toBe(true);
      expect(await store.claimComment(ISLAND, 't2_ann')).toBe(false);
      expect(await store.claimComment(ISLAND, 't2_bob')).toBe(true);
      expect(await store.claimComment('2026-12-02', 't2_ann')).toBe(true);
      await store.releaseComment(ISLAND, 't2_ann');
      expect(await store.hasCommented(ISLAND, 't2_ann')).toBe(false);
      expect(await store.claimComment(ISLAND, 't2_ann')).toBe(true);
    });

    it('remembers where a player\'s result comment is', async () => {
      expect(await store.getCommentUrl(ISLAND, 't2_ann')).toBeNull();
      await store.setComment(ISLAND, 't2_ann', { id: 't1_c1', url: 'https://reddit.test/c1' });
      expect(await store.getCommentUrl(ISLAND, 't2_ann')).toBe('https://reddit.test/c1');
      expect(await store.getCommentUrl(ISLAND, 't2_bob')).toBeNull();
      expect(await store.getCommentUrl('2026-12-02', 't2_ann')).toBeNull();
    });

    it('forgets a deleted post\'s thread and the island\'s link to it, and remembers that it was deleted', async () => {
      await store.setPostIsland('t3_first', ISLAND);
      await store.setPostThread('t3_first', 't1_thread');
      await store.setIslandPost(ISLAND, 't3_first');
      await store.setPostIsland('t3_second', ISLAND);
      expect(await store.isPostRemoved('t3_second')).toBe(false);
      await store.removePost('t3_second');
      expect(await store.isPostRemoved('t3_second')).toBe(true);
      expect(await store.getIslandPost(ISLAND)).toBe('t3_first');
      await store.removePost('t3_first');
      expect(await store.getPostThread('t3_first')).toBeNull();
      expect(await store.getIslandPost(ISLAND)).toBeNull();
      // Which island the post showed is kept, so it is never handed a different one.
      expect(await store.getPostIsland('t3_first')).toBe(ISLAND);
      await store.removePost('t3_unknown');
      expect(await store.isPostRemoved('t3_unknown')).toBe(true);
      expect(await store.isPostRemoved('t3_never_seen')).toBe(false);
    });

    it('forgets a deleted result comment and lets the player post again, keeping the result', async () => {
      await store.addRoute(ISLAND, route('t2_ann'));
      await store.claimComment(ISLAND, 't2_ann');
      await store.setComment(ISLAND, 't2_ann', { id: 't1_mine', url: 'https://reddit.test/mine' });
      await store.removeComment('t1_someone_elses', 't3_post');
      expect(await store.getCommentUrl(ISLAND, 't2_ann')).toBe('https://reddit.test/mine');
      expect(await store.hasCommented(ISLAND, 't2_ann')).toBe(true);
      await store.removeComment('t1_mine', 't3_post');
      expect(await store.getCommentUrl(ISLAND, 't2_ann')).toBeNull();
      expect(await store.hasCommented(ISLAND, 't2_ann')).toBe(false);
      expect(await store.claimComment(ISLAND, 't2_ann')).toBe(true);
      expect(await store.getRoute(ISLAND, 't2_ann')).not.toBeNull();
    });

    it('forgets a deleted results thread, and only that post\'s', async () => {
      await store.setPostThread('t3_one', 't1_thread_one');
      await store.setPostThread('t3_two', 't1_thread_two');
      await store.removeComment('t1_thread_one', 't3_one');
      expect(await store.getPostThread('t3_one')).toBeNull();
      expect(await store.getPostThread('t3_two')).toBe('t1_thread_two');
      await store.removeComment('t1_not_the_thread', 't3_two');
      expect(await store.getPostThread('t3_two')).toBe('t1_thread_two');
    });

    it('remembers a post\'s results thread', async () => {
      expect(await store.getPostThread('t3_abc')).toBeNull();
      await store.setPostThread('t3_abc', 't1_thread');
      expect(await store.getPostThread('t3_abc')).toBe('t1_thread');
      expect(await store.getPostThread('t3_other')).toBeNull();
    });

    it('lets the winner\'s flair be claimed once per island, and again after a release', async () => {
      expect(await store.claimFlair(ISLAND)).toBe(true);
      expect(await store.claimFlair(ISLAND)).toBe(false);
      expect(await store.claimFlair('2026-12-02')).toBe(true);
      await store.releaseFlair(ISLAND);
      expect(await store.claimFlair(ISLAND)).toBe(true);
    });

    it('lets the daily post be claimed once per island, and again after a release', async () => {
      expect(await store.claimDailyPost(ISLAND)).toBe(true);
      expect(await store.claimDailyPost(ISLAND)).toBe(false);
      expect(await store.claimDailyPost('2026-12-02')).toBe(true);
      await store.releaseDailyPost(ISLAND);
      expect(await store.claimDailyPost(ISLAND)).toBe(true);
    });

    it('remembers the first island this installation ever opened', async () => {
      expect(await store.pinFirstIsland('2026-12-05')).toBe('2026-12-05');
      expect(await store.pinFirstIsland('2026-12-09')).toBe('2026-12-05');
      expect(await store.pinFirstIsland('2026-12-01')).toBe('2026-12-05');
    });

    it('keeps islands separate', async () => {
      await store.addRoute(ISLAND, route('t2_ann'));
      expect(await store.routeCount('2026-12-02')).toBe(0);
      expect(await store.leaderboard('2026-12-02', 10)).toEqual([]);
      expect((await store.landings('2026-12-02'))[16]).toBe(0);
    });
  });
}
