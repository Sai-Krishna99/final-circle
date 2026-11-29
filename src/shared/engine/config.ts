/** Landing, Move 1, Move 2, Move 3, Last square. */
export const ROUNDS = 5;
export const LAST_ROUND = ROUNDS - 1;

export interface GameConfig {
  players: number;
  hearts: number;
  /** Furthest a player may be from the last square in each round. */
  zone: readonly number[];
  /** Chance that a square starts with 0, 1 or 2 gear on the ground. */
  groundGearWeights: readonly [number, number, number];
  /** Gear in each crate landing on Move 1, Move 2 and Move 3. */
  crates: readonly (readonly number[])[];
  /** Fewest squares between a crate and the one placed before it, where the map allows. */
  crateSpacing: number;
  /** Hide opponents' gear from the player's view. */
  fog: boolean;
}

export const DEFAULT_CONFIG: GameConfig = {
  players: 24,
  hearts: 2,
  zone: [99, 3, 2, 1, 0],
  groundGearWeights: [0.3, 0.45, 0.25],
  crates: [[3], [4], [5]],
  crateSpacing: 3,
  fog: false,
};

export const TWIST_IDS = ['none', 'rich-island', 'heavy-drop', 'three-hearts', 'double-drop', 'fog'] as const;
export type TwistId = (typeof TWIST_IDS)[number];

const TWISTS: Record<TwistId, Partial<GameConfig>> = {
  none: {},
  'rich-island': { groundGearWeights: [0.1, 0.5, 0.4] },
  'heavy-drop': { crates: [[3], [4], [8]] },
  'three-hearts': { hearts: 3 },
  'double-drop': { crates: [[3], [3, 3], [6]] },
  fog: { fog: true },
};

export function configFor(twist: TwistId): GameConfig {
  return { ...DEFAULT_CONFIG, ...TWISTS[twist] };
}
