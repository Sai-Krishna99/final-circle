import { distance, type Cell } from './grid';
import { inZone } from './island';
import { isStanding, legalMoves, type MatchState } from './match';
import type { Rng } from './rng';

export type PersonaKind = 'bold' | 'careful' | 'steady' | 'loose';

/** How a house player weighs gear against danger, and how often it strays from its best option. */
export interface Persona {
  kind: PersonaKind;
  greed: number;
  caution: number;
  temperature: number;
}

export const PERSONAS: Record<PersonaKind, Persona> = {
  bold: { kind: 'bold', greed: 1.6, caution: 0.5, temperature: 0.5 },
  careful: { kind: 'careful', greed: 0.8, caution: 2.2, temperature: 0.4 },
  steady: { kind: 'steady', greed: 1.1, caution: 1.2, temperature: 0.6 },
  loose: { kind: 'loose', greed: 0.6, caution: 0.6, temperature: 2.5 },
};

export function makePersona(rng: Rng): Persona {
  const roll = rng();
  if (roll < 0.2) return PERSONAS.bold;
  if (roll < 0.45) return PERSONAS.careful;
  return roll < 0.85 ? PERSONAS.steady : PERSONAS.loose;
}

function landingScore(state: MatchState, persona: Persona, cell: Cell): number {
  const firstCrate = state.island.crates.find(crate => crate.round === 1);
  const nearCrate = firstCrate && distance(cell, firstCrate.cell) === 1 ? 0.8 : 0;
  const stranded = inZone(state.island, state.config, cell, 1) ? 0 : -5;
  return persona.greed * (state.ground[cell] as number) + nearCrate + stranded - 0.08 * distance(cell, state.island.lastSquare);
}

/** Gear on the square plus any crate landing on it this round. */
function prizeAt(state: MatchState, cell: Cell): number {
  const landing = state.island.crates.filter(crate => crate.round === state.round && crate.cell === cell);
  return (state.ground[cell] as number) + landing.reduce((sum, crate) => sum + crate.gear, 0);
}

function moveScore(state: MatchState, player: number, persona: Persona, cell: Cell): number {
  const own = state.gear[player] as number;
  let stronger = 0;
  let equal = 0;
  state.position.forEach((position, other) => {
    if (other === player || !isStanding(state, other) || distance(position, cell) > 1) return;
    if ((state.gear[other] as number) > own) stronger++;
    else if (state.gear[other] === own) equal++;
  });
  const prize = prizeAt(state, cell);
  const chance = stronger > 0 ? 0.12 / stronger : 1 / (1 + 0.7 * equal);
  const risk = Math.min(1, 0.4 * stronger) * (0.6 + 0.25 * prize) * (state.hearts[player] === 1 ? 2.2 : 1);
  return persona.greed * prize * chance - persona.caution * risk - 0.1 * distance(cell, state.island.lastSquare);
}

function softmaxPick(rng: Rng, options: readonly Cell[], scores: readonly number[], temperature: number): Cell {
  const best = Math.max(...scores);
  const weights = scores.map(score => Math.exp((score - best) / temperature));
  let roll = rng() * weights.reduce((sum, weight) => sum + weight, 0);
  for (let index = 0; index < options.length; index++) {
    roll -= weights[index] as number;
    if (roll <= 0) return options[index] as Cell;
  }
  return options[options.length - 1] as Cell;
}

/** The square a house player moves to this round. Throws if the player is out or the match is finished. */
export function houseChoice(state: MatchState, player: number, persona: Persona, rng: Rng): Cell {
  const options = legalMoves(state, player);
  if (options.length === 0) throw new Error(`Player ${player} has no legal move in round ${state.round}.`);
  if (options.length === 1) return options[0] as Cell;
  const scores = options.map(cell => (state.round === 0 ? landingScore(state, persona, cell) : moveScore(state, player, persona, cell)));
  return softmaxPick(rng, options, scores, persona.temperature);
}
