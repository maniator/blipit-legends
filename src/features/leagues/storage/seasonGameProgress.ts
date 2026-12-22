import { appLog } from "@shared/utils/logger";

import { type BallgameDb, getDb } from "@storage/db";
import type { GameSaveSetup, StateSnapshot } from "@storage/types";

/**
 * A season game that was left before its end, kept so that it can go on. Every such game has its
 * own entry.
 *
 * They live in localStorage and not with the saves: season games must not show up in the saves
 * list or use one of its slots, and a page that is closing can only write synchronously.
 */
export interface SeasonGameProgress {
  seed: string;
  setup: GameSaveSetup & { seasonGameId: string };
  stateSnapshot: StateSnapshot;
}

const KEY_PREFIX = "seasonGameInProgress:";
/** Holds the season game's id while it is the last game played, so a reload opens it again. */
const LAST_GAME_KEY = "seasonGameWasLast";
/** Older versions kept a single game here, and "true" under LAST_GAME_KEY. */
const SINGLE_GAME_KEY = "seasonGameInProgress";

const parseProgress = (stored: string | null): SeasonGameProgress | null => {
  try {
    const progress = JSON.parse(stored ?? "null");
    return progress?.setup?.seasonGameId && progress.stateSnapshot?.state ? progress : null;
  } catch {
    return null;
  }
};

/** Gives a game kept by an older version its own entry. */
const moveSingleGame = (): void => {
  const stored = localStorage.getItem(SINGLE_GAME_KEY);
  if (stored === null) return;
  const id = parseProgress(stored)?.setup.seasonGameId;
  // Removed first, because there may be no room for the game twice.
  localStorage.removeItem(SINGLE_GAME_KEY);
  if (!id) return;
  try {
    if (localStorage.getItem(KEY_PREFIX + id) === null) {
      localStorage.setItem(KEY_PREFIX + id, stored);
    }
    if (localStorage.getItem(LAST_GAME_KEY) === "true") localStorage.setItem(LAST_GAME_KEY, id);
  } catch (err) {
    localStorage.setItem(SINGLE_GAME_KEY, stored);
    throw err;
  }
};

export const writeSeasonGameProgress = (progress: SeasonGameProgress): void => {
  const { seasonGameId } = progress.setup;
  try {
    moveSingleGame();
    localStorage.setItem(LAST_GAME_KEY, seasonGameId);
    localStorage.setItem(KEY_PREFIX + seasonGameId, JSON.stringify(progress));
  } catch (err) {
    appLog.warn("[seasonGameProgress] could not keep the season game:", err);
  }
};

export const clearSeasonGameProgress = (seasonGameId: string): void => {
  try {
    moveSingleGame();
    localStorage.removeItem(KEY_PREFIX + seasonGameId);
  } catch (err) {
    appLog.warn("[seasonGameProgress] could not drop the season game:", err);
  }
};

/** Call when another game starts. Season games stay kept, for when they are opened again. */
export const markOtherGameStarted = (): void => {
  try {
    moveSingleGame();
    localStorage.removeItem(LAST_GAME_KEY);
  } catch {
    // Storage is unavailable, so nothing was marked either.
  }
};

/** The season game that was the last game played, or null if that was another kind of game. */
export const lastSeasonGameId = (): string | null => {
  try {
    moveSingleGame();
    return localStorage.getItem(LAST_GAME_KEY);
  } catch {
    return null;
  }
};

export const readSeasonGameProgress = (seasonGameId: string): SeasonGameProgress | null => {
  try {
    moveSingleGame();
    return parseProgress(localStorage.getItem(KEY_PREFIX + seasonGameId));
  } catch {
    return null;
  }
};

/** Drops kept games that can't go on: they were finished another way, or their season ended. */
export const dropClosedSeasonGames = async (
  getDbFn: () => Promise<BallgameDb> = getDb,
): Promise<void> => {
  const ids = Object.keys(localStorage)
    .filter((key) => key.startsWith(KEY_PREFIX))
    .map((key) => key.slice(KEY_PREFIX.length));
  for (const id of ids) {
    if (!(await isSeasonGameOpen(id, getDbFn))) clearSeasonGameProgress(id);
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
