/**
 * Plays a whole game without a screen, for the league games a player skips.
 *
 * This file is the boundary between league code and the gameplay engine: league code imports
 * from here, never from @feat/gameplay/context/*.
 *
 * It uses the reducer and pitch handler of a game on screen, so a game that is skipped ends
 * exactly like the same game (teams, starters, seed) being watched.
 */
import type { GameAction, State } from "@feat/gameplay/context/index";
import { createFreshGameState } from "@feat/gameplay/context/initialState";
import { getDefaultDecisionValues } from "@feat/gameplay/context/managerDecisionValues";
import reducer from "@feat/gameplay/context/reducer";
import type { PitchHandlerOptions } from "@feat/gameplay/hooks/usePitchDispatch";
import { createPitchHandler } from "@feat/gameplay/hooks/usePitchDispatch";
import { buildSetTeamsPayload } from "@feat/gameplay/utils/buildSetTeamsPayload";
import { getRngState, getSeed, reinitSeed, restoreRng, restoreSeed } from "@shared/utils/rng";

import type { ExhibitionGameSetup } from "@storage/types";

export type { GameSummary } from "./summarizeGame";
export { countInnings, summarizeGame } from "./summarizeGame";

/** Far more pitches than any real game needs; a normal game takes about 300. */
export const MAX_PITCHES = 5000;

export interface HeadlessGameOptions {
  setup: ExhibitionGameSetup & { seed: string };
  /** SP/RP roles by player id, [away, home], for the AI's pitching changes. */
  pitcherRoles: PitchHandlerOptions["allTeamPitcherRoles"];
}

export interface HeadlessGame {
  finalState: State;
  /** PRNG position after the last pitch. Null on the new engine, which has its own. */
  rngState: number | null;
}

const reduce = reducer(() => {});

/** The state of the game before its first pitch. */
export const setUpGame = (setup: HeadlessGameOptions["setup"]): State =>
  reduce(createFreshGameState([setup.awayTeam, setup.homeTeam]), {
    type: "setTeams",
    payload: buildSetTeamsPayload(setup),
  });

const playToTheEnd = ({ setup, pitcherRoles }: HeadlessGameOptions): State => {
  let state = setUpGame(setup);
  const decisionValues = getDefaultDecisionValues();

  for (let pitch = 0; !state.gameOver; pitch++) {
    if (pitch >= MAX_PITCHES) {
      throw new Error(`The game with seed ${setup.seed} did not end after ${MAX_PITCHES} pitches`);
    }
    // React applies the actions of a pitch only after the pitch handler has run. Applying them
    // sooner would draw random numbers in another order and give another game.
    const actions: GameAction[] = [];
    createPitchHandler({
      dispatch: (action) => actions.push(action),
      currentState: state,
      managerMode: false,
      strategy: "balanced",
      managedTeam: 0,
      skipDecision: false,
      allTeamPitcherRoles: pitcherRoles,
      decisionValues,
    })();
    state = actions.reduce(reduce, state);
  }
  return state;
};

/** Plays with the seed and puts the shared PRNG back, so that a game on screen isn't disturbed. */
export const withOwnRandomness = <T>(seed: string, play: () => T): T => {
  const seedBefore = getSeed();
  const rngBefore = getRngState();
  reinitSeed(seed);
  try {
    return play();
  } finally {
    if (seedBefore !== null) restoreSeed(seedBefore.toString(36));
    if (rngBefore !== null) restoreRng(rngBefore);
  }
};

/** Plays the game described by `setup` from its seed to the last out. Synchronous. */
export const runHeadlessGameSim = (options: HeadlessGameOptions): HeadlessGame =>
  withOwnRandomness(options.setup.seed, () => ({
    finalState: playToTheEnd(options),
    rngState: getRngState(),
  }));
