import { describe, expect, it } from 'vitest';
import type { PersonaKind } from '../../shared/engine/house';
import { keyedWith } from './daily';
import { HOUSE_NAMES, buildSeats } from './lobby';
import type { RouteRecord, Seat } from './store';

const keyed = keyedWith('test-secret');

function routes(count: number): RouteRecord[] {
  return Array.from({ length: count }, (_, index) => ({
    userId: `t2_user${index}`,
    username: `user${index}`,
    route: [index, index, 24, 24, 24],
    place: 5,
    shared: false,
    gear: 1,
    hearts: 2,
    finishedAt: index,
    late: false,
  }));
}

const houseSeats = (seats: Seat[]) => seats.filter(seat => seat.kind === 'house');
const routeSeats = (seats: Seat[]) => seats.filter(seat => seat.kind === 'route');

describe('HOUSE_NAMES', () => {
  it('has at least 30 distinct names, all starting "House "', () => {
    expect(HOUSE_NAMES.length).toBeGreaterThanOrEqual(30);
    expect(new Set(HOUSE_NAMES).size).toBe(HOUSE_NAMES.length);
    expect(HOUSE_NAMES.every(name => /^House [A-Z][a-z]+$/.test(name))).toBe(true);
  });
});

describe('buildSeats', () => {
  it('fills an empty island with 23 differently named house players behind the player', () => {
    const seats = buildSeats([], 24, 't2_me', keyed);
    expect(seats).toHaveLength(24);
    expect(seats[0]).toEqual({ kind: 'you' });
    expect(houseSeats(seats)).toHaveLength(23);
    const names = houseSeats(seats).map(seat => (seat.kind === 'house' ? seat.name : ''));
    expect(new Set(names).size).toBe(23);
    expect(names.every(name => name.startsWith('House '))).toBe(true);
  });

  it('seats every recorded route when there are fewer than 23, then house players', () => {
    const seats = buildSeats(routes(5), 24, 't2_me', keyed);
    expect(seats).toHaveLength(24);
    expect(routeSeats(seats)).toHaveLength(5);
    expect(houseSeats(seats)).toHaveLength(18);
    expect(seats.slice(1, 6).every(seat => seat.kind === 'route')).toBe(true);
    const seated = routeSeats(seats).map(seat => (seat.kind === 'route' ? seat.username : '')).sort();
    expect(seated).toEqual(['user0', 'user1', 'user2', 'user3', 'user4']);
    const user3 = seats.find(seat => seat.kind === 'route' && seat.username === 'user3');
    expect(user3).toEqual({ kind: 'route', username: 'user3', route: [3, 3, 24, 24, 24] });
  });

  it('seats exactly 23 different routes when more are available', () => {
    const seats = buildSeats(routes(40), 24, 't2_me', keyed);
    const names = routeSeats(seats).map(seat => (seat.kind === 'route' ? seat.username : ''));
    expect(names).toHaveLength(23);
    expect(new Set(names).size).toBe(23);
    expect(houseSeats(seats)).toHaveLength(0);
  });

  it('never seats the player\'s own route', () => {
    const own = routes(1);
    const alone = buildSeats(own, 24, 't2_user0', keyed);
    expect(routeSeats(alone)).toHaveLength(0);
    expect(houseSeats(alone)).toHaveLength(23);
    const many = buildSeats(routes(40), 24, 't2_user7', keyed);
    expect(routeSeats(many).some(seat => seat.kind === 'route' && seat.username === 'user7')).toBe(false);
  });

  it('seats a user once even if their route is listed twice', () => {
    const doubled = [...routes(3), ...routes(3)];
    expect(routeSeats(buildSeats(doubled, 24, 't2_me', keyed))).toHaveLength(3);
  });

  it('gives the same seats for the same inputs and a different pick under a different key', () => {
    expect(buildSeats(routes(40), 24, 't2_me', keyed)).toEqual(buildSeats(routes(40), 24, 't2_me', keyed));
    expect(buildSeats(routes(40), 24, 't2_me', keyedWith('other'))).not.toEqual(buildSeats(routes(40), 24, 't2_me', keyed));
  });

  it('draws house temperaments 20% bold, 25% careful, 40% steady, 15% loose', () => {
    const counts: Record<PersonaKind, number> = { bold: 0, careful: 0, steady: 0, loose: 0 };
    let total = 0;
    for (let lobby = 0; lobby < 90; lobby++) {
      for (const seat of buildSeats([], 24, 't2_me', keyedWith(`secret-${lobby}`))) {
        if (seat.kind !== 'house') continue;
        counts[seat.persona]++;
        total++;
      }
    }
    expect(total).toBe(90 * 23);
    expect(Math.abs(counts.bold / total - 0.2)).toBeLessThan(0.1);
    expect(Math.abs(counts.careful / total - 0.25)).toBeLessThan(0.1);
    expect(Math.abs(counts.steady / total - 0.4)).toBeLessThan(0.1);
    expect(Math.abs(counts.loose / total - 0.15)).toBeLessThan(0.1);
  });

  it('seats only the player in a one-player match', () => {
    expect(buildSeats(routes(5), 1, 't2_me', keyed)).toEqual([{ kind: 'you' }]);
  });
});
