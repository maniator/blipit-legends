/**
 * The league games that were left before their end, for the pages around them.
 *
 * The only place where pages ask this. Today they are kept in localStorage. Games of the new
 * engine are to be kept in the engineGames collection.
 */
import { loadLeagueGame } from "@feat/leagues/utils/leagueGame";
import { forgetStartedGame } from "@feat/saves/storage/startedGame";

import { getDb } from "@storage/db";
import type { SaveRecord } from "@storage/types";

import {
  lastSeasonGameId,
  readSeasonGameProgress,
  writeSeasonGameProgress,
} from "./seasonGameProgress";

export interface KeptLeagueGame {
  inning: number;
  /** Whether it was managed or watched. */
  choice: "manage" | "watch";
}

/** How a league game was left, or null when it was never begun. */
export const keptLeagueGame = (seasonGameId: string): KeptLeagueGame | null => {
  const kept = readSeasonGameProgress(seasonGameId);
  if (!kept) return null;
  return {
    inning: kept.stateSnapshot.state.inning,
    choice: kept.setup.managedTeam === null ? "watch" : "manage",
  };
};

/** The league game that a plain "continue" would open, or null if another game was played since. */
export const lastLeagueGameId = (): string | null => {
  const id = lastSeasonGameId();
  return id !== null && readSeasonGameProgress(id) ? id : null;
};

/**
 * Makes this league game the one that `Game` continues when it gets no setup, exactly as it was
 * left: also who was managed, and whether Manager Mode was on.
 *
 * @returns False when the game was never begun, or is no longer kept.
 */
export const continueLeagueGame = (seasonGameId: string): boolean => {
  const kept = readSeasonGameProgress(seasonGameId);
  if (!kept) return false;
  writeSeasonGameProgress(kept);
  // `Game` would prefer a game that was started and not yet saved.
  forgetStartedGame();
  return true;
};

/**
 * Lets a league game go on from a save that was made during it, so that its result counts.
 *
 * @returns The league game's id. Null when the save is of another kind of game, or when the
 * league game can't be played any more: the save is then a copy that counts for no season.
 */
export const continueLeagueGameFromSave = async ({
  seed,
  setup,
  stateSnapshot,
}: SaveRecord): Promise<string | null> => {
  const id = leagueGameIdOfSave({ setup, stateSnapshot });
  if (id === null || !stateSnapshot || stateSnapshot.state.gameOver) return null;
  const game = await loadLeagueGame(await getDb(), id);
  if (game.status !== "open") return null;
  // Older saves of a watched game name a managed team, although nobody could manage it.
  const managedTeam = game.playersSide === null ? null : setup.managedTeam;
  writeSeasonGameProgress({
    seed,
    setup: { ...setup, managedTeam, seasonGameId: id },
    stateSnapshot,
  });
  return id;
};

/** The league game that a save was made in. */
export const leagueGameIdOfSave = ({
  setup,
  stateSnapshot,
}: Pick<SaveRecord, "setup" | "stateSnapshot">): string | null => {
  const id = setup?.seasonGameId ?? stateSnapshot?.state?.gameInstanceId;
  return id?.startsWith("sg_") ? id : null;
};
