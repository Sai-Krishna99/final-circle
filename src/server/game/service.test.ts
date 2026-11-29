import { beforeEach, describe, expect, it } from 'vitest';
import { CELL_COUNT, distance, type Cell } from '../../shared/engine/grid';
import { IllegalMoveError } from '../../shared/engine/match';
import { standings } from '../../shared/engine/standings';
import { configFor } from '../../shared/engine/config';
import { closesAt, dailyIsland, keyedWith } from './daily';
import { MemoryStore } from './memoryStore';
import { replay } from './replay';
import { GameService, RunStateError } from './service';
import { DAY1, DAY2, DAY4, during, greedy, playOut, reckless, session } from './serviceTesting';
import type { RouteRecord } from './store';

const SECRET = 'test-secret';
const keyed = keyedWith(SECRET);
const last = dailyIsland(keyed, DAY1).island.lastSquare;
const far = Array.from({ length: CELL_COUNT }, (_, cell) => cell).find(cell => distance(cell, last) >= 3) as Cell;
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

let store: MemoryStore;
let service: GameService;
beforeEach(() => {
  store = new MemoryStore();
  service = new GameService(store, SECRET);
});

describe('open', () => {
  it('starts a run with a full lobby and nothing played', async () => {
    const snapshot = await service.open(session('ann'), DAY1);
    expect(snapshot.board.round).toBe(0);
    expect(snapshot.rounds).toEqual([]);
    expect(snapshot.outcome).toBeNull();
    expect(snapshot.practice).toBe(false);
    expect(snapshot.seats).toHaveLength(24);
    expect(snapshot.seats[0]).toEqual({ name: 'ann', house: false });
    expect(snapshot.island).toEqual({ id: DAY1, number: 1, name: dailyIsland(keyed, DAY1).name, twist: 'none', lastSquare: dailyIsland(keyed, DAY1).island.lastSquare, hearts: 2 });
  });

  it('fills an island nobody has played with labelled house players', async () => {
    const opponents = (await service.open(session('ann'), DAY1)).seats.slice(1);
    expect(opponents).toHaveLength(23);
    expect(opponents.every(seat => seat.house && seat.name.startsWith('House '))).toBe(true);
  });

  it('never changes the lobby when opened again', async () => {
    const first = await service.open(session('ann', during(DAY1, 1)), DAY1);
    const stored = await store.getRun(DAY1, 't2_ann', false);
    const second = await service.open(session('ann', during(DAY1, 5)), DAY1);
    expect(second).toEqual(first);
    expect(await store.getRun(DAY1, 't2_ann', false)).toEqual(stored);
  });

  it('refuses an island whose day has not started', async () => {
    await expect(service.open(session('ann', during(DAY1)), DAY2)).rejects.toThrow(RunStateError);
    await expect(service.move(session('ann', during(DAY1)), DAY2, 0, last)).rejects.toThrow(RunStateError);
    expect(await store.getRun(DAY2, 't2_ann', false)).toBeNull();
    expect((await service.open(session('ann', during(DAY2, 0)), DAY2)).board.round).toBe(0);
  });

  it('numbers islands from the first one this installation opened', async () => {
    expect((await service.open(session('ann', during(DAY2)), DAY2)).island.number).toBe(1);
    expect((await service.open(session('ann', during(DAY4)), DAY4)).island.number).toBe(3);
    expect((await service.card(DAY2, during(DAY4), null)).island.number).toBe(1);
  });

  it('rejects an island id that is not a date', async () => {
    await expect(service.open(session('ann'), 'tomorrow')).rejects.toThrow(Error);
  });
});

describe('move', () => {
  it('resolves the round and shows what happened', async () => {
    await service.open(session('ann'), DAY1);
    const snapshot = await service.move(session('ann'), DAY1, 0, last);
    expect(snapshot.board.round).toBe(1);
    expect(snapshot.board.you.position).toBe(last);
    expect(snapshot.rounds).toHaveLength(1);
    expect(snapshot.rounds[0]).toMatchObject({ round: 0, cell: last });
  });

  it('rejects a move for a round that is not the next one, changing nothing', async () => {
    await service.open(session('ann'), DAY1);
    await service.move(session('ann'), DAY1, 0, last);
    const stored = await store.getRun(DAY1, 't2_ann', false);
    await expect(service.move(session('ann'), DAY1, 0, last)).rejects.toThrow(RunStateError);
    await expect(service.move(session('ann'), DAY1, 2, last)).rejects.toThrow(RunStateError);
    expect(await store.getRun(DAY1, 't2_ann', false)).toEqual(stored);
  });

  it('rejects an illegal square, changing nothing', async () => {
    await service.open(session('ann'), DAY1);
    await service.move(session('ann'), DAY1, 0, last);
    const stored = await store.getRun(DAY1, 't2_ann', false);
    await expect(service.move(session('ann'), DAY1, 1, far)).rejects.toThrow(IllegalMoveError);
    expect(await store.getRun(DAY1, 't2_ann', false)).toEqual(stored);
  });

  it('rejects a move before the run is opened and after it is finished', async () => {
    await expect(service.move(session('ann'), DAY1, 0, last)).rejects.toThrow(RunStateError);
    await playOut(service, session('ann'), DAY1);
    await expect(service.move(session('ann'), DAY1, 5, last)).rejects.toThrow(RunStateError);
    await expect(service.move(session('ann'), DAY1, 0, last)).rejects.toThrow(RunStateError);
  });
});

describe('finishing an official run', () => {
  it('reports the player\'s place in the match', async () => {
    const snapshot = await playOut(service, session('ann'), DAY1, greedy);
    const run = (await store.getRun(DAY1, 't2_ann', false))!;
    const final = replay(run, dailyIsland(keyed, DAY1), keyed).states.at(-1)!;
    const mine = standings(final).find(placement => placement.player === 0)!;
    expect(snapshot.board.finished).toBe(true);
    expect(run.finished).toBe(true);
    expect(snapshot.outcome).toMatchObject({ place: mine.place, shared: mine.shared, players: 24, gear: final.gear[0], hearts: final.hearts[0] });
    expect(snapshot.outcome!.winners.length).toBeGreaterThanOrEqual(1);
  });

  it('records the route, the landing and the result', async () => {
    const snapshot = await playOut(service, session('ann'), DAY1, greedy);
    const run = (await store.getRun(DAY1, 't2_ann', false))!;
    const route = (await store.getRoute(DAY1, 't2_ann'))!;
    expect(route).toMatchObject({ userId: 't2_ann', username: 'ann', route: run.choices, place: snapshot.outcome!.place, gear: snapshot.outcome!.gear, hearts: snapshot.outcome!.hearts, late: false });
    expect(await store.routeCount(DAY1)).toBe(1);
    const landings = await store.landings(DAY1);
    expect(landings[run.choices[0]!]).toBe(1);
    expect(sum(landings)).toBe(1);
  });

  it('seats an earlier player, under their username, in a later player\'s lobby', async () => {
    await playOut(service, session('ann'), DAY1, greedy);
    const annLanding = (await store.getRoute(DAY1, 't2_ann'))!.route[0]!;
    const opened = await service.open(session('bob'), DAY1);
    const annSeat = opened.seats.findIndex(seat => seat.name === 'ann');
    expect(annSeat).toBeGreaterThan(0);
    expect(opened.seats[annSeat]).toEqual({ name: 'ann', house: false });
    const landed = await service.move(session('bob'), DAY1, 0, annLanding);
    expect(landed.rounds[0]!.roster.map(entry => entry.seat)).toContain(annSeat);
  });

  it('finishes the run of a player who goes out early and keeps their short route', async () => {
    let early = 0;
    for (let n = 0; n < 12; n++) {
      const snapshot = await playOut(service, session(`rash${n}`), DAY1, reckless);
      const run = (await store.getRun(DAY1, `t2_rash${n}`, false))!;
      expect(snapshot.outcome).not.toBeNull();
      expect(run.finished).toBe(true);
      expect((await store.getRoute(DAY1, `t2_rash${n}`))!.route).toEqual(run.choices);
      if (run.choices.length < 5) {
        early++;
        expect(snapshot.board.you.standing).toBe(false);
        expect(snapshot.rounds).toHaveLength(5);
      }
    }
    expect(early).toBeGreaterThan(0);
  });

  it('marks a run finished after the day closed as late', async () => {
    await playOut(service, session('ann', closesAt(DAY1) - 1), DAY1);
    await playOut(service, session('bob', closesAt(DAY1)), DAY1);
    expect((await store.getRoute(DAY1, 't2_ann'))!.late).toBe(false);
    expect((await store.getRoute(DAY1, 't2_bob'))!.late).toBe(true);
  });
});

describe('stats', () => {
  it('counts a streak of consecutive days played', async () => {
    await playOut(service, session('ann', during(DAY1)), DAY1);
    expect(await store.getStats('t2_ann')).toMatchObject({ streak: 1, runs: 1, lastPlayedOn: DAY1 });
    await playOut(service, session('ann', during(DAY2)), DAY2);
    expect(await store.getStats('t2_ann')).toMatchObject({ streak: 2, runs: 2, lastPlayedOn: DAY2 });
    await playOut(service, session('ann', during(DAY4)), DAY4);
    expect(await store.getStats('t2_ann')).toMatchObject({ streak: 1, runs: 3, lastPlayedOn: DAY4 });
  });

  it('leaves the streak alone when an older island is played on the same day', async () => {
    await playOut(service, session('ann', during(DAY1)), DAY1);
    await playOut(service, session('ann', during(DAY2)), DAY2);
    await playOut(service, session('ann', during(DAY2, 13)), '2026-11-30');
    expect(await store.getStats('t2_ann')).toMatchObject({ streak: 2, runs: 3, lastPlayedOn: DAY2 });
  });

  it('counts a win only for first place', async () => {
    const places: number[] = [];
    for (let n = 0; n < 30; n++) {
      const snapshot = await playOut(service, session(`p${n}`), DAY1, greedy);
      places.push(snapshot.outcome!.place);
      expect((await store.getStats(`t2_p${n}`)).wins).toBe(snapshot.outcome!.place === 1 ? 1 : 0);
    }
    expect(places).toContain(1);
  });
});

describe('practice', () => {
  it('is refused until the official run is finished', async () => {
    await expect(service.open(session('ann'), DAY1, true)).rejects.toThrow(RunStateError);
    await service.open(session('ann'), DAY1);
    await expect(service.open(session('ann'), DAY1, true)).rejects.toThrow(RunStateError);
  });

  it('starts a fresh lobby that never counts', async () => {
    const official = await service.open(session('ann', during(DAY1, 1)), DAY1);
    const officialLanding = await service.move(session('ann', during(DAY1, 1)), DAY1, 0, last);
    await playOut(service, session('ann', during(DAY1, 1)), DAY1);
    const statsBefore = await store.getStats('t2_ann');

    const practice = await service.open(session('ann', during(DAY1, 2)), DAY1, true);
    expect(practice.practice).toBe(true);
    expect(practice.board.round).toBe(0);
    expect(official.practice).toBe(false);
    const practiceLanding = await service.move(session('ann', during(DAY1, 2)), DAY1, 0, last, true);
    expect(practiceLanding.board.squares.map(square => square.players)).not.toEqual(officialLanding.board.squares.map(square => square.players));

    await playOut(service, session('ann', during(DAY1, 2)), DAY1, greedy, true);
    expect(await store.routeCount(DAY1)).toBe(1);
    expect(sum(await store.landings(DAY1))).toBe(1);
    expect(await store.getStats('t2_ann')).toEqual(statsBefore);
  });

  it('resumes an unfinished practice run and starts a new one after it is finished', async () => {
    await playOut(service, session('ann', during(DAY1, 1)), DAY1);
    await service.open(session('ann', during(DAY1, 2)), DAY1, true);
    await service.open(session('ann', during(DAY1, 3)), DAY1, true);
    expect((await store.getRun(DAY1, 't2_ann', true))!.startedAt).toBe(during(DAY1, 2));
    await playOut(service, session('ann', during(DAY1, 4)), DAY1, greedy, true);
    const again = await service.open(session('ann', during(DAY1, 5)), DAY1, true);
    expect(again.outcome).toBeNull();
    expect((await store.getRun(DAY1, 't2_ann', true))!.startedAt).toBe(during(DAY1, 5));
  });

  it('never seats the player against their own recorded route', async () => {
    await playOut(service, session('ann', during(DAY1, 1)), DAY1);
    const practice = await service.open(session('ann', during(DAY1, 2)), DAY1, true);
    expect(practice.seats.slice(1).some(seat => seat.name === 'ann')).toBe(false);
    expect(practice.seats.slice(1).every(seat => seat.house)).toBe(true);
  });
});

describe('requests arriving at the same moment', () => {
  it('builds one lobby when a run is opened twice at once', async () => {
    const [first, second] = await Promise.all([
      service.open(session('ann', during(DAY1, 1)), DAY1),
      service.open(session('ann', during(DAY1, 2)), DAY1),
    ]);
    expect(second).toEqual(first);
    expect(await service.open(session('ann', during(DAY1, 3)), DAY1)).toEqual(first);
  });

  it('accepts only one of two different moves for the same round', async () => {
    await service.open(session('ann'), DAY1);
    const results = await Promise.allSettled([
      service.move(session('ann'), DAY1, 0, last),
      service.move(session('ann'), DAY1, 0, last - 1),
    ]);
    const accepted = results.filter(result => result.status === 'fulfilled');
    const refused = results.filter(result => result.status === 'rejected');
    expect(accepted).toHaveLength(1);
    expect(refused).toHaveLength(1);
    expect((refused[0] as PromiseRejectedResult).reason).toBeInstanceOf(RunStateError);
    const stored = (await store.getRun(DAY1, 't2_ann', false))!;
    expect(stored.choices).toHaveLength(1);
    const shown = (accepted[0] as PromiseFulfilledResult<Awaited<ReturnType<GameService['move']>>>).value;
    expect(shown.board.you.position).toBe(stored.choices[0]);
  });
});

describe('a finish that fails halfway', () => {
  class FlakyStore extends MemoryStore {
    failures = 1;
    override async addRoute(islandId: string, route: RouteRecord): Promise<boolean> {
      if (this.failures > 0) {
        this.failures--;
        throw new Error('storage hiccup');
      }
      return super.addRoute(islandId, route);
    }
  }

  it('records the route, landing and stats the next time the run is opened', async () => {
    const flaky = new FlakyStore();
    const flakyService = new GameService(flaky, SECRET);
    await expect(playOut(flakyService, session('ann', during(DAY1, 3)), DAY1)).rejects.toThrow('storage hiccup');
    expect((await flaky.getRun(DAY1, 't2_ann', false))!.finished).toBe(true);
    expect(await flaky.getRoute(DAY1, 't2_ann')).toBeNull();

    const reopened = await flakyService.open(session('ann', during(DAY1, 9)), DAY1);
    const route = (await flaky.getRoute(DAY1, 't2_ann'))!;
    expect(route).toMatchObject({ place: reopened.outcome!.place, finishedAt: during(DAY1, 3), late: false });
    expect(sum(await flaky.landings(DAY1))).toBe(1);
    expect(await flaky.getStats('t2_ann')).toMatchObject({ runs: 1, streak: 1, lastPlayedOn: DAY1 });

    await flakyService.open(session('ann', during(DAY1, 10)), DAY1);
    expect((await flaky.getStats('t2_ann')).runs).toBe(1);
  });
});

describe('rules pinned to an island', () => {
  it('keeps playing an island by the rules it was first opened with', async () => {
    await store.pinIslandRules(DAY1, { twist: 'three-hearts', config: configFor('three-hearts') });
    const snapshot = await service.open(session('ann'), DAY1);
    expect(snapshot.island.twist).toBe('three-hearts');
    expect(snapshot.board.you.hearts).toBe(3);
  });

  it('tells the screen how many hearts the island starts with, from its own rules', async () => {
    expect((await service.open(session('bob'), DAY1)).island.hearts).toBe(2);
    await store.pinIslandRules(DAY4, { twist: 'none', config: { ...configFor('none'), hearts: 4 } });
    const snapshot = await service.open(session('ann', during(DAY4)), DAY4);
    expect(snapshot.island).toMatchObject({ twist: 'none', hearts: 4 });
    expect((await service.card(DAY4, during(DAY4), null)).island.hearts).toBe(4);
  });

  it('pins the day\'s rules when an island is first opened', async () => {
    await service.open(session('ann'), DAY1);
    const pinned = await store.pinIslandRules(DAY1, { twist: 'fog', config: configFor('fog') });
    expect(pinned).toEqual({ twist: 'none', config: configFor('none') });
  });

  it('serves a finished run\'s outcome as it was recorded', async () => {
    const finished = await playOut(service, session('ann'), DAY1, greedy);
    const run = (await store.getRun(DAY1, 't2_ann', false))!;
    expect(run.outcome).toEqual(finished.outcome);
    await store.saveRun({ ...run, outcome: { ...run.outcome!, place: 99 } }, run.choices.length);
    expect((await service.open(session('ann'), DAY1)).outcome!.place).toBe(99);
  });
});

describe('a visitor who is not logged in', () => {
  it('cannot open, move or read results', async () => {
    const nobody = { userId: '', username: '', now: during(DAY1) };
    await expect(service.open(nobody, DAY1)).rejects.toThrow(RunStateError);
    await expect(service.move(nobody, DAY1, 0, last)).rejects.toThrow(RunStateError);
    await expect(service.results(nobody, DAY1)).rejects.toThrow(RunStateError);
    expect(await store.getRun(DAY1, '', false)).toBeNull();
  });
});

describe('coaching', () => {
  it('coaches a first official run from the first screen to the last move', async () => {
    const ann = session('ann');
    const opened = await service.open(ann, DAY1);
    expect(opened.coach).toBe(true);
    const moved = await service.move(ann, DAY1, 0, opened.board.legal[0] as Cell);
    expect(moved.coach).toBe(true);
  });

  it('stops coaching once the player has finished an official run', async () => {
    await playOut(service, session('ann'), DAY1);
    expect((await service.open(session('ann'), DAY1)).coach).toBe(false);
    expect((await service.open(session('ann', during(DAY2)), DAY2)).coach).toBe(false);
  });

  it('never coaches a practice run', async () => {
    await playOut(service, session('ann'), DAY1);
    expect((await service.open(session('ann'), DAY1, true)).coach).toBe(false);
  });
});

describe('the winner\'s route', () => {
  const routeOf = async (name: string, seat: number, practice = false) => {
    const run = (await store.getRun(DAY1, `t2_${name}`, practice))!;
    const states = replay(run, dailyIsland(keyed, DAY1), keyed).states.slice(1);
    return states.map(state => ({ cell: state.position[seat], gear: state.gear[seat] }));
  };

  it('is not sent before the run is finished', async () => {
    const opened = await service.open(session('ann'), DAY1);
    expect(opened.winner).toBeNull();
    expect((await service.move(session('ann'), DAY1, 0, far)).winner).toBeNull();
  });

  it('gives the squares and gear of the first other winner, round by round', async () => {
    const snapshot = await playOut(service, session('ann'), DAY1, reckless);
    const seat = snapshot.outcome!.winners.find(winner => winner !== 0)!;
    expect(seat).toBe(Math.min(...snapshot.outcome!.winners.filter(winner => winner !== 0)));
    expect(snapshot.winner).toEqual({ seat, stops: await routeOf('ann', seat) });
    expect(snapshot.winner!.stops).toHaveLength(5);
    expect(snapshot.winner!.stops[4]!.cell).toBe(last);
    expect((await service.open(session('ann'), DAY1)).winner).toEqual(snapshot.winner);
  });

  it('is left out when the player is the only winner', async () => {
    await playOut(service, session('ann'), DAY1, reckless);
    const run = (await store.getRun(DAY1, 't2_ann', false))!;
    await store.saveRun({ ...run, outcome: { ...run.outcome!, place: 1, shared: false, winners: [0] } }, run.choices.length);
    expect((await service.open(session('ann'), DAY1)).winner).toBeNull();
  });

  it('shows another winner when first place is shared', async () => {
    await playOut(service, session('ann'), DAY1, reckless);
    const run = (await store.getRun(DAY1, 't2_ann', false))!;
    await store.saveRun({ ...run, outcome: { ...run.outcome!, place: 1, shared: true, winners: [0, 7, 3] } }, run.choices.length);
    expect((await service.open(session('ann'), DAY1)).winner!.seat).toBe(3);
  });

  it('is sent for a finished practice run too', async () => {
    await playOut(service, session('ann'), DAY1);
    const practice = await playOut(service, session('ann', during(DAY1, 2)), DAY1, reckless, true);
    const seat = practice.outcome!.winners.find(winner => winner !== 0)!;
    expect(practice.winner).toEqual({ seat, stops: await routeOf('ann', seat, true) });
  });
});
