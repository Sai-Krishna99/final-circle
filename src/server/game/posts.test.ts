import { beforeEach, describe, expect, it } from 'vitest';
import { configFor } from '../../shared/engine/config';
import { THREAD_TEXT } from './comment';
import { closesAt, dailyIsland, keyedWith } from './daily';
import { MemoryStore } from './memoryStore';
import { createDailyPost, flairText, islandForPost, postTitle, postUrl, runDailyJob, type PostDeps } from './posts';
import { GameService } from './service';
import { DAY1, DAY2, during, greedy, playOut, session } from './serviceTesting';

const SECRET = 'test-secret';
const keyed = keyedWith(SECRET);

let store: MemoryStore;
let titles: string[];
let threads: { postId: string; text: string }[];
let flairs: { username: string; text: string }[];
let deps: PostDeps;
beforeEach(() => {
  store = new MemoryStore();
  titles = [];
  threads = [];
  flairs = [];
  deps = {
    store,
    keyed,
    submit: async title => {
      titles.push(title);
      return `t3_post${titles.length}`;
    },
    startThread: async (postId, text) => {
      threads.push({ postId, text });
      return `t1_thread${threads.length}`;
    },
    setFlair: async (username, text) => {
      flairs.push({ username, text });
    },
  };
});

describe('postTitle', () => {
  it('names the island, with its twist when it has one', () => {
    expect(postTitle({ number: 1, name: 'Salt Marsh', twist: 'none' })).toBe('Final Circle #1: Salt Marsh');
    expect(postTitle({ number: 3, name: 'Gull Ridge', twist: 'heavy-drop' })).toBe('Final Circle #3: Gull Ridge (Heavy drop)');
  });
});

describe('postUrl', () => {
  it('gives the address of a post, with or without the id prefix', () => {
    expect(postUrl('final_circle_dev', 't3_abc12')).toBe('https://www.reddit.com/r/final_circle_dev/comments/abc12/');
    expect(postUrl('final_circle_dev', 'abc12')).toBe('https://www.reddit.com/r/final_circle_dev/comments/abc12/');
  });
});

describe('createDailyPost', () => {
  it('records the newest post of an island, scheduled or forced', async () => {
    expect(await store.getIslandPost(DAY1)).toBeNull();
    await createDailyPost(deps, during(DAY1));
    expect(await store.getIslandPost(DAY1)).toBe('t3_post1');
    await createDailyPost(deps, during(DAY1), true);
    expect(await store.getIslandPost(DAY1)).toBe('t3_post2');
  });

  it('submits today\'s post once and maps it to today\'s island', async () => {
    const first = await createDailyPost(deps, during(DAY1));
    expect(first).toEqual({ postId: 't3_post1', islandId: DAY1, created: true });
    expect(titles).toEqual([`Final Circle #1: ${dailyIsland(keyed, DAY1).name}`]);
    expect(await store.getPostIsland('t3_post1')).toBe(DAY1);
    expect(await createDailyPost(deps, during(DAY1, 20))).toEqual({ postId: null, islandId: DAY1, created: false });
    expect(titles).toHaveLength(1);
  });

  it('numbers a fresh installation\'s first post 1, whatever the date', async () => {
    await createDailyPost(deps, during('2026-11-29'));
    await createDailyPost(deps, during('2026-11-30'));
    expect(titles[0]).toMatch(/^Final Circle #1: /);
    expect(titles[1]).toMatch(/^Final Circle #2: /);
  });

  it('submits one post when called twice at once', async () => {
    const results = await Promise.all([createDailyPost(deps, during(DAY1)), createDailyPost(deps, during(DAY1))]);
    expect(results.filter(result => result.created)).toHaveLength(1);
    expect(titles).toHaveLength(1);
  });

  it('submits a new post the next day', async () => {
    await createDailyPost(deps, during(DAY1));
    expect((await createDailyPost(deps, during(DAY2))).created).toBe(true);
    expect(await store.getPostIsland('t3_post2')).toBe(DAY2);
  });

  it('starts a results thread on the new post and remembers it', async () => {
    await createDailyPost(deps, during(DAY1));
    expect(threads).toEqual([{ postId: 't3_post1', text: THREAD_TEXT }]);
    expect(await store.getPostThread('t3_post1')).toBe('t1_thread1');
  });

  it('still creates the post when the results thread cannot be started', async () => {
    const noThread: PostDeps = { ...deps, startThread: async () => { throw new Error('comments are locked'); } };
    expect(await createDailyPost(noThread, during(DAY1))).toEqual({ postId: 't3_post1', islandId: DAY1, created: true });
    expect(await store.getPostIsland('t3_post1')).toBe(DAY1);
    expect(await store.getIslandPost(DAY1)).toBe('t3_post1');
    expect(await store.getPostThread('t3_post1')).toBeNull();
  });

  it('lets the post be tried again after a failed submission', async () => {
    const failing: PostDeps = { ...deps, submit: async () => { throw new Error('reddit is down'); } };
    await expect(createDailyPost(failing, during(DAY1))).rejects.toThrow('reddit is down');
    expect((await createDailyPost(deps, during(DAY1))).created).toBe(true);
  });

  it('does not post twice when the post was made but recording its island failed', async () => {
    class Hiccup extends MemoryStore {
      failures = 1;
      override async setPostIsland(postId: string, islandId: string): Promise<void> {
        if (this.failures-- > 0) throw new Error('storage hiccup');
        return super.setPostIsland(postId, islandId);
      }
    }
    const flaky: PostDeps = { ...deps, store: new Hiccup() };
    await expect(createDailyPost(flaky, during(DAY1))).rejects.toThrow('storage hiccup');
    expect((await createDailyPost(flaky, during(DAY1))).created).toBe(false);
    expect(titles).toHaveLength(1);
  });

  it('submits another post for the same island when forced, and stops the scheduled one repeating it', async () => {
    const forced = await createDailyPost(deps, during(DAY1), true);
    expect(forced.created).toBe(true);
    expect((await createDailyPost(deps, during(DAY1))).created).toBe(false);
    const again = await createDailyPost(deps, during(DAY1), true);
    expect(again).toEqual({ postId: 't3_post2', islandId: DAY1, created: true });
    expect(await store.getPostIsland('t3_post2')).toBe(DAY1);
  });

  it('titles the post by the island\'s pinned rules', async () => {
    await store.pinIslandRules(DAY1, { twist: 'fog', config: configFor('fog') });
    await createDailyPost(deps, during(DAY1));
    expect(titles[0]).toMatch(/^Final Circle #1: .+ \(Fog bank\)$/);
  });
});

describe('islandForPost', () => {
  it('returns the island a post was made for', async () => {
    await createDailyPost(deps, during(DAY1));
    expect(await islandForPost(store, 't3_post1', during(DAY2))).toBe(DAY1);
  });

  it('gives a post with no island today\'s island, for good', async () => {
    expect(await islandForPost(store, 't3_handmade', during(DAY1))).toBe(DAY1);
    expect(await islandForPost(store, 't3_handmade', during(DAY2))).toBe(DAY1);
  });
});

describe('runDailyJob', () => {
  const jobDeps = () => ({ ...deps, service: new GameService(store, SECRET) });

  it('creates today\'s post and records yesterday\'s winner', async () => {
    const job = jobDeps();
    await playOut(job.service, session('ann', during(DAY1)), DAY1, greedy);
    await runDailyJob(job, closesAt(DAY1) + 60_000);
    expect(titles).toHaveLength(1);
    expect(titles[0]).toContain('Final Circle #2');
    expect((await store.getWinner(DAY1))?.username).toBe('ann');
  });

  it('still creates the post when nobody played yesterday', async () => {
    await runDailyJob(jobDeps(), closesAt(DAY1) + 60_000);
    expect(titles).toHaveLength(1);
    expect(await store.getWinner(DAY1)).toBeNull();
  });

  it('does nothing more when it runs twice', async () => {
    const job = jobDeps();
    await playOut(job.service, session('ann', during(DAY1)), DAY1, greedy);
    await runDailyJob(job, closesAt(DAY1) + 60_000);
    await playOut(job.service, session('bob', closesAt(DAY1) + 90_000), DAY1, greedy);
    await runDailyJob(job, closesAt(DAY1) + 120_000);
    expect(titles).toHaveLength(1);
    expect((await store.getWinner(DAY1))?.username).toBe('ann');
  });

  it('still creates today\'s post when closing yesterday fails, and reports the failure', async () => {
    const job = jobDeps();
    job.service.closeIsland = async () => { throw new Error('close failed'); };
    await expect(runDailyJob(job, closesAt(DAY1) + 60_000)).rejects.toThrow('close failed');
    expect(titles).toHaveLength(1);
  });

  it('still closes yesterday when today\'s post cannot be created', async () => {
    const job = { ...jobDeps(), submit: async () => { throw new Error('reddit is down'); } };
    await playOut(job.service, session('ann', during(DAY1)), DAY1, greedy);
    await expect(runDailyJob(job, closesAt(DAY1) + 60_000)).rejects.toThrow('reddit is down');
    expect((await store.getWinner(DAY1))?.username).toBe('ann');
  });
});

describe('the winner\'s flair', () => {
  const jobDeps = (overrides: Partial<PostDeps> = {}) => ({ ...deps, ...overrides, service: new GameService(store, SECRET) });

  it('reads as the island\'s number', () => {
    expect(flairText({ number: 5 })).toBe('Island 5 winner');
  });

  it('is given once to the winner the close recorded', async () => {
    const job = jobDeps();
    await playOut(job.service, session('ann', during(DAY1)), DAY1, greedy);
    await runDailyJob(job, closesAt(DAY1) + 60_000);
    expect(flairs).toEqual([{ username: 'ann', text: 'Island 1 winner' }]);
    await playOut(job.service, session('bob', closesAt(DAY1) + 90_000), DAY1, greedy);
    await runDailyJob(job, closesAt(DAY1) + 3_600_000);
    expect(flairs).toHaveLength(1);
  });

  it('is not given when nobody finished in time', async () => {
    await runDailyJob(jobDeps(), closesAt(DAY1) + 60_000);
    expect(flairs).toEqual([]);
  });

  it('never stops the daily post, and is tried again on the next run', async () => {
    let refusals = 1;
    const job = jobDeps({
      setFlair: async (username, text) => {
        if (refusals-- > 0) throw new Error('flair is switched off');
        flairs.push({ username, text });
      },
    });
    await playOut(job.service, session('ann', during(DAY1)), DAY1, greedy);
    await runDailyJob(job, closesAt(DAY1) + 60_000);
    expect(titles).toHaveLength(1);
    expect(flairs).toEqual([]);
    await runDailyJob(job, closesAt(DAY1) + 3_600_000);
    expect(flairs).toEqual([{ username: 'ann', text: 'Island 1 winner' }]);
    expect(titles).toHaveLength(1);
  });
});

describe('storage that fails at the wrong moment', () => {
  it('still creates the post and its thread when the island\'s post cannot be recorded', async () => {
    class NoRecord extends MemoryStore {
      override async setIslandPost(): Promise<void> {
        throw new Error('storage hiccup');
      }
    }
    const flaky: PostDeps = { ...deps, store: new NoRecord() };
    expect(await createDailyPost(flaky, during(DAY1))).toEqual({ postId: 't3_post1', islandId: DAY1, created: true });
    expect(threads).toHaveLength(1);
  });

  it('records an island\'s post the first time that post is opened, if nothing is recorded', async () => {
    expect(await islandForPost(store, 't3_old', during(DAY1))).toBe(DAY1);
    expect(await store.getIslandPost(DAY1)).toBe('t3_old');
    await store.setPostIsland('t3_second', DAY1);
    await islandForPost(store, 't3_second', during(DAY1));
    expect(await store.getIslandPost(DAY1)).toBe('t3_old');
  });

  it('does not let a failed flair release fail the job', async () => {
    class Stuck extends MemoryStore {
      override async releaseFlair(): Promise<void> {
        throw new Error('storage hiccup');
      }
    }
    const stuck = new Stuck();
    const service = new GameService(stuck, SECRET);
    await playOut(service, session('ann', during(DAY1)), DAY1, greedy);
    const job = { ...deps, store: stuck, service, setFlair: async () => { throw new Error('flair is switched off'); } };
    await expect(runDailyJob(job, closesAt(DAY1) + 60_000)).resolves.toBeUndefined();
    expect(titles).toHaveLength(1);
  });
});

describe('a deleted post that is opened again', () => {
  it('keeps its own island and is never linked to as an island\'s post', async () => {
    await createDailyPost(deps, during(DAY1));
    await store.removePost('t3_post1');
    expect(await islandForPost(store, 't3_post1', during(DAY2))).toBe(DAY1);
    expect(await store.getIslandPost(DAY1)).toBeNull();
    await store.removePost('t3_stray');
    await islandForPost(store, 't3_stray', during(DAY2));
    expect(await store.getIslandPost(DAY2)).toBeNull();
  });
});
