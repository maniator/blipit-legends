/**
 * The league games that were left before their end, for the pages around them.
 *
 * The only place where pages ask this. They are kept in localStorage. Games of the new
 * engine are in the engineGames collection, and have a note here (`seasonGameProgress.ts`).
 */
import { loadLeagueGame } from "@feat/leagues/utils/leagueGame";
import { leagueGameIdOfSave } from "@feat/leagues/utils/leagueSave";
import { forgetLeftGame, readLeftGame } from "@feat/saves/storage/leftGame";
import { forgetStartedGame } from "@feat/saves/storage/startedGame";

import { getDb } from "@storage/db";
import type { SaveRecord } from "@storage/types";

import {
  lastSeasonGameId,
  pitchOf,
  readSeasonGameProgress,
  writeSeasonGameProgress,
} from "./seasonGameProgress";

export interface KeptLeagueGame {
  inning: number;
  /** Runs of the visitors and of the home team. */
  score: [number, number];
  /** Whether it was managed or watched. */
  choice: "manage" | "watch";
}

/** How a league game was left, or null when it was never begun. */
export const keptLeagueGame = (seasonGameId: string): KeptLeagueGame | null => {
  const kept = readSeasonGameProgress(seasonGameId);
  if (!kept) return null;
  return {
    inning: kept.stateSnapshot.state.inning,
    score: kept.stateSnapshot.state.score,
    choice: kept.setup.managedTeam === null ? "watch" : "manage",
  };
};

/**
 * The league game that a plain "continue" would open, or null if another game was played since.
 * What this tab was playing counts before what another tab played last.
 */
export const lastLeagueGameId = (): string | null => {
  if (readLeftGame() !== null) return null;
  const id = lastSeasonGameId();
  return id !== null && readSeasonGameProgress(id) ? id : null;
};

/**
 * Makes this league game the one that `Game` continues when it gets no setup, exactly as it was
 * left: also whether it was managed, and whether Manager Mode was on.
 *
 * @param playersSide - The side of the player's own team, or null when it isn't in this game. Games
 * left on an older version may name the other team, which could be picked then.
 * @returns False when the game was never begun, or is no longer kept.
 */
export const continueLeagueGame = (seasonGameId: string, playersSide: 0 | 1 | null): boolean => {
  const kept = readSeasonGameProgress(seasonGameId);
  if (!kept) return false;
  const managedTeam = kept.setup.managedTeam === null ? null : playersSide;
  writeSeasonGameProgress({ ...kept, setup: { ...kept.setup, managedTeam } });
  // `Game` would prefer another game that this tab was playing.
  forgetStartedGame();
  forgetLeftGame();
  return true;
};

export type SavedLeagueGame =
  /** It goes on at its own page. */
  | { status: "continued"; seasonGameId: string }
  /** Another kind of save, or the league game can't be played any more. */
  | { status: "not_playable" }
  /** The player keeps what was played since the save. */
  | { status: "declined" };

/**
 * Lets a league game go on from a save that was made during it, so that its result counts. Asks
 * first when that loses something.
 *
 * @throws When the season can't be read or the game can't be kept. Nothing has changed then.
 */
export const continueLeagueGameFromSave = async (
  save: SaveRecord,
  signal: AbortSignal,
): Promise<SavedLeagueGame> => {
  const { seed, setup, stateSnapshot } = save;
  const id = leagueGameIdOfSave(save);
  if (id === null || !stateSnapshot || stateSnapshot.state.gameOver) {
    return { status: "not_playable" };
  }
  const db = await getDb();
  // One that is over but wasn't counted yet still looks open. Home shows this file's games too,
  // and has no other use for what counts them.
  const { countFinishedLeagueGames } = await import("@feat/leagues/utils/finishNewEngineGame");
  await countFinishedLeagueGames(db);
  const game = await loadLeagueGame(db, id);
  signal.throwIfAborted();
  if (game.status !== "open") return { status: "not_playable" };

  // Older saves always name a managed team, also when the game was only watched.
  const managedTeam = setup.managedTeam === null ? null : game.playersSide;
  const progress = {
    ...{ seed, stateSnapshot },
    setup: { ...setup, managedTeam, seasonGameId: id },
    chosen: true as const,
  };
  const kept = readSeasonGameProgress(id);
  if (kept && pitchOf(kept) > pitchOf(progress)) {
    const goBack = window.confirm(
      `You have played this league game further, up to inning ${kept.stateSnapshot.state.inning}. ` +
        `Loading this save takes it back to inning ${stateSnapshot.state.inning}. Continue?`,
    );
    if (!goBack) return { status: "declined" };
  }
  if (!writeSeasonGameProgress(progress)) throw new Error("No room to keep the league game");
  return { status: "continued", seasonGameId: id };
};
