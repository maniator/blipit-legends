/**
 * The boundary between league code and a game on screen. League code imports from here,
 * never from @feat/gameplay/context/*. A skipped game is played by the engine adapter.
 */
import type { State } from "@feat/gameplay/context/index";
import { createFreshGameState } from "@feat/gameplay/context/initialState";
import reducer from "@feat/gameplay/context/reducer";
import { buildSetTeamsPayload } from "@feat/gameplay/utils/buildSetTeamsPayload";
import { getRngState, getSeed, reinitSeed, restoreRng, restoreSeed } from "@shared/utils/rng";

import type { ExhibitionGameSetup } from "@storage/types";

export type { GameSummary } from "./summarizeGame";
export { countInnings, summarizeGame } from "./summarizeGame";

/** Far more pitches than any real game needs; a normal game takes about 300. */
export const MAX_PITCHES = 5000;

export interface HeadlessGameOptions {
  setup: ExhibitionGameSetup & { seed: string };
  /** SP/RP roles by player id, [away, home]. Kept for callers that still pass them. */
  pitcherRoles?: [Record<string, string>, Record<string, string>];
}

export interface HeadlessGame {
  finalState: State;
  /** PRNG position after the last pitch. Null when the engine has its own. */
  rngState: number | null;
}

const reduce = reducer(() => {});

/** The state of the game before its first pitch. */
export const setUpGame = (setup: HeadlessGameOptions["setup"]): State =>
  reduce(createFreshGameState([setup.awayTeam, setup.homeTeam]), {
    type: "setTeams",
    payload: buildSetTeamsPayload(setup),
  });

/** Runs `play` with `seed` and puts the shared PRNG back, so a game on screen isn't disturbed. */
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
