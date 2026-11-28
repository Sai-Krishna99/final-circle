import type { PersonaKind } from '../../shared/engine/house';
import type { Keyed } from './daily';
import type { RouteRecord, Seat } from './store';

const HOUSE_WORDS = [
  'Heron', 'Otter', 'Marten', 'Gull', 'Badger', 'Moth', 'Pike', 'Wren', 'Tern', 'Vole', 'Lynx', 'Crow', 'Hare', 'Finch', 'Newt', 'Stoat',
  'Drake', 'Kite', 'Fox', 'Adder', 'Curlew', 'Shrike', 'Plover', 'Egret', 'Lark', 'Rook', 'Teal', 'Swift', 'Dunlin', 'Grebe', 'Petrel', 'Merlin',
];

/** Names for house players. Every one starts "House " so a house player can never pass for a redditor. */
export const HOUSE_NAMES: readonly string[] = HOUSE_WORDS.map(word => `House ${word}`);

function byKey<T>(items: readonly T[], key: (item: T, index: number) => number): T[] {
  return items
    .map((item, index) => ({ item, index, order: key(item, index) }))
    .sort((a, b) => a.order - b.order || a.index - b.index)
    .map(entry => entry.item);
}

function personaFor(roll: number): PersonaKind {
  if (roll < 0.2) return 'bold';
  if (roll < 0.45) return 'careful';
  return roll < 0.85 ? 'steady' : 'loose';
}

/**
 * Chooses a run's lobby: the player in seat 0, then recorded routes from other users, then house
 * players for whatever is left. `keyed` decides the pick, so the same inputs always give the same lobby.
 */
export function buildSeats(routes: readonly RouteRecord[], players: number, userId: string, keyed: Keyed): Seat[] {
  const others = new Map<string, RouteRecord>();
  for (const route of routes) {
    if (route.userId !== userId && !others.has(route.userId)) others.set(route.userId, route);
  }
  const chosen = byKey([...others.values()], route => keyed(`seat:${route.userId}`)).slice(0, Math.max(0, players - 1));
  const routeSeats: Seat[] = chosen.map(route => ({ kind: 'route', username: route.username, route: [...route.route] }));

  const names = byKey(HOUSE_NAMES, (_, index) => keyed(`house-name:${index}`));
  const houseCount = Math.max(0, players - 1 - routeSeats.length);
  const houseSeats: Seat[] = Array.from({ length: houseCount }, (_, index) => ({
    kind: 'house',
    name: index < names.length ? (names[index] as string) : `${names[index % names.length]} ${Math.floor(index / names.length) + 1}`,
    persona: personaFor(keyed(`house-persona:${index}`) / 2 ** 32),
  }));

  return [{ kind: 'you' }, ...routeSeats, ...houseSeats];
}
