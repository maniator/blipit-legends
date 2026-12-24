/**
 * Plays a whole game without a screen, for the league games a player skips.
 *
 * This file is the boundary between league code and the gameplay engine: league code imports
 * from here, never from @feat/gameplay/context/*.
 *
 * It uses the reducer and pitch handler of a game on screen, so a game that is skipped ends
 * exactly like the same game (teams, starters, seed) being watched.
 */
import type { State } from "@feat/gameplay/context/index";
import { createFreshGameState } from "@feat/gameplay/context/initialState";
import { screenReducer } from "@feat/gameplay/context/screenReducer";
import type { PitchHandlerOptions } from "@feat/gameplay/hooks/usePitchDispatch";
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

/** The state of the game before its first pitch. */
export const setUpGame = (setup: HeadlessGameOptions["setup"]): State =>
  screenReducer(createFreshGameState([setup.awayTeam, setup.homeTeam]), {
    type: "setTeams",
    payload: buildSetTeamsPayload(setup),
  });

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
