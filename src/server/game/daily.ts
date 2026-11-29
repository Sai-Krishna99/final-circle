import { createHmac } from 'node:crypto';
import { configFor, type GameConfig, type TwistId } from '../../shared/engine/config';
import { makeIsland, type Island } from '../../shared/engine/island';
import type { IslandRules } from './store';

/** A number that depends on a secret and a label. Every seed and random draw on the server comes from one. */
export type Keyed = (label: string) => number;

/** The first four bytes, as an unsigned number, of HMAC-SHA256(secret, label). */
export function keyedWith(secret: string): Keyed {
  return label => createHmac('sha256', secret).update(label).digest().readUInt32BE(0);
}

export const FIRST_ISLAND = '2026-12-01';
export const LAUNCH_TWISTS: readonly TwistId[] = ['none', 'rich-island', 'heavy-drop', 'three-hearts', 'fog', 'double-drop'];

const DAY_MS = 86_400_000;
const FIRST_WORDS = ['Salt', 'Gull', 'Amber', 'Low', 'Rust', 'Pale', 'North', 'Quiet', 'Grey', 'Wren', 'Stone', 'Late', 'Tall', 'Brisk', 'Lone', 'Heron'];
const SECOND_WORDS = ['Marsh', 'Ridge', 'Spit', 'Reach', 'Shoal', 'Fen', 'Point', 'Holm', 'Sound', 'Bight', 'Skerry', 'Head', 'Bank', 'Cove', 'Ness', 'Strand'];

/** The first millisecond of an island's UTC day. Throws if the id is not a real YYYY-MM-DD date. */
function startOf(islandId: string): number {
  const start = /^\d{4}-\d{2}-\d{2}$/.test(islandId) ? Date.parse(`${islandId}T00:00:00Z`) : NaN;
  if (Number.isNaN(start) || islandIdAt(start) !== islandId) throw new Error(`Not an island id: "${islandId}".`);
  return start;
}

/** An island's id is its UTC date. */
export function islandIdAt(now: number): string {
  return new Date(now).toISOString().slice(0, 10);
}

/** An island's number, counting from `first` as 1. Each installation numbers its islands from the first one it opened. */
export function dayNumber(islandId: string, first: string = FIRST_ISLAND): number {
  return Math.round((startOf(islandId) - startOf(first)) / DAY_MS) + 1;
}

/** The first millisecond of the island's own UTC day. */
export function opensAt(islandId: string): number {
  return startOf(islandId);
}

/** The first millisecond of the next UTC day. */
export function closesAt(islandId: string): number {
  return startOf(islandId) + DAY_MS;
}

export function previousIslandId(islandId: string): string {
  return islandIdAt(startOf(islandId) - DAY_MS);
}

export interface DailyIsland {
  id: string;
  number: number;
  name: string;
  twist: TwistId;
  config: GameConfig;
  island: Island;
}

/** The rules today's code gives an island: its place in the twist rotation and that twist's numbers. */
export function dailyRules(islandId: string): IslandRules {
  const index = (((dayNumber(islandId) - 1) % LAUNCH_TWISTS.length) + LAUNCH_TWISTS.length) % LAUNCH_TWISTS.length;
  const twist = LAUNCH_TWISTS[index] as TwistId;
  return { twist, config: configFor(twist) };
}

/**
 * Builds an island. Pass the rules it was pinned to, so later tuning never changes an island already
 * played, and the installation's first island, so its number counts from there.
 */
export function dailyIsland(keyed: Keyed, islandId: string, rules: IslandRules = dailyRules(islandId), firstIsland: string = FIRST_ISLAND): DailyIsland {
  const number = dayNumber(islandId, firstIsland);
  const { twist, config } = rules;
  const first = FIRST_WORDS[keyed(`name-a:${islandId}`) % FIRST_WORDS.length] as string;
  const second = SECOND_WORDS[keyed(`name-b:${islandId}`) % SECOND_WORDS.length] as string;
  return {
    id: islandId,
    number,
    name: `${first} ${second}`,
    twist,
    config,
    island: makeIsland(keyed(`ground:${islandId}`), keyed(`crates:${islandId}`), config),
  };
}
