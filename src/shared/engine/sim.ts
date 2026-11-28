import { ROUNDS, type GameConfig } from './config';
import { houseChoice, makePersona } from './house';
import { makeIsland, type Island } from './island';
import { isStanding, newMatch, resolveRound, type MatchState } from './match';
import { makeRng, seedFromText, type Rng } from './rng';
import { standings } from './standings';

/** Plays a whole match of house players and returns the state after each of the five rounds. */
export function playHouseMatch(island: Island, config: GameConfig, rng: Rng): MatchState[] {
  const personas = Array.from({ length: config.players }, () => makePersona(rng));
  const states: MatchState[] = [];
  let state = newMatch(island, config);
  while (state.round < ROUNDS) {
    const current = state;
    const choices = personas.map((persona, player) => (isStanding(current, player) ? houseChoice(current, player, persona, rng) : null));
    state = resolveRound(current, choices).state;
    states.push(state);
  }
  return states;
}

export interface SimReport {
  matches: number;
  /** Mean players standing after each of the five rounds. */
  standingPerRound: number[];
  /** Share of players who finish with no gear. */
  zeroGearShare: number;
  /** Share of matches where a first-place finisher held the most gear after Move 2. */
  leaderAfterMove2Wins: number;
  meanWinnerGear: number;
}

function countStanding(state: MatchState): number {
  return state.outRound.filter(round => round === -1).length;
}

/** Plays `matchesPerSeed` house matches on the island built from each seed and summarises them. For balance checks only. */
export function simulate(seeds: readonly number[], matchesPerSeed: number, config: GameConfig): SimReport {
  const standingTotals = new Array<number>(ROUNDS).fill(0);
  let matches = 0;
  let players = 0;
  let zeroGear = 0;
  let leaderWins = 0;
  let winnerGear = 0;

  for (const seed of seeds) {
    const island = makeIsland(seed, seedFromText(`crates:${seed}`), config);
    const rng = makeRng(seed * 31 + 7);
    for (let match = 0; match < matchesPerSeed; match++) {
      const states = playHouseMatch(island, config, rng);
      const final = states[ROUNDS - 1] as MatchState;
      const afterMove2 = states[2] as MatchState;
      const winners = standings(final).filter(placement => placement.place === 1).map(placement => placement.player);
      const mostGear = Math.max(...afterMove2.gear);

      matches++;
      states.forEach((state, round) => {
        standingTotals[round] = (standingTotals[round] as number) + countStanding(state);
      });
      players += config.players;
      zeroGear += final.gear.filter(gear => gear === 0).length;
      if (winners.some(player => afterMove2.gear[player] === mostGear)) leaderWins++;
      winnerGear += final.gear[winners[0] as number] as number;
    }
  }

  return {
    matches,
    standingPerRound: standingTotals.map(total => total / matches),
    zeroGearShare: zeroGear / players,
    leaderAfterMove2Wins: leaderWins / matches,
    meanWinnerGear: winnerGear / matches,
  };
}
