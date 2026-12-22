import { appLog } from "@shared/utils/logger";

import { type BallgameDb, getDb } from "@storage/db";
import type { GameSaveSetup, StateSnapshot } from "@storage/types";

/**
 * The season game being played, kept so that a reload does not lose it.
 *
 * It lives in localStorage and not with the saves: season games must not show up in the saves
 * list or use one of its slots, and a page that is closing can only write synchronously.
 */
export interface SeasonGameProgress {
  seed: string;
  setup: GameSaveSetup & { seasonGameId: string };
  stateSnapshot: StateSnapshot;
}

const PROGRESS_KEY = "seasonGameInProgress";
/** Set while the last game played was a season game, so a reload doesn't open another one. */
const LAST_GAME_KEY = "seasonGameWasLast";

export const writeSeasonGameProgress = (progress: SeasonGameProgress): void => {
  try {
    localStorage.setItem(LAST_GAME_KEY, "true");
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress));
  } catch (err) {
    appLog.warn("[seasonGameProgress] could not keep the season game:", err);
  }
};

/** Drops the kept game, unless it is a different one (kept by another tab, for example). */
export const clearSeasonGameProgress = (seasonGameId: string): void => {
  if (readSeasonGameProgress()?.setup.seasonGameId !== seasonGameId) return;
  localStorage.removeItem(PROGRESS_KEY);
};

/** Call when another game starts. The season game stays kept, for when it is opened again. */
export const markOtherGameStarted = (): void => {
  try {
    localStorage.removeItem(LAST_GAME_KEY);
  } catch {
    // Storage is unavailable, so nothing was marked either.
  }
};

export const wasSeasonGameLast = (): boolean => {
  try {
    return localStorage.getItem(LAST_GAME_KEY) !== null;
  } catch {
    return false;
  }
};

export const readSeasonGameProgress = (): SeasonGameProgress | null => {
  try {
    const progress = JSON.parse(localStorage.getItem(PROGRESS_KEY) ?? "null");
    return progress?.setup?.seasonGameId && progress.stateSnapshot?.state ? progress : null;
  } catch {
    return null;
  }
};

/** Whether the game still counts: it has no result yet, and its season is still being played. */
export const isSeasonGameOpen = async (
  seasonGameId: string,
  getDbFn: () => Promise<BallgameDb> = getDb,
): Promise<boolean> => {
  const db = await getDbFn();
  const game = await db.seasonGames.findOne(seasonGameId).exec();
  if (!game || game.status === "completed") return false;
  const season = await db.seasons.findOne(game.seasonId).exec();
  return season?.status === "active";
};
