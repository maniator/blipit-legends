import { removeEngineGame } from "@feat/engineGames/storage/engineSaves";
import type { EngineGameRecord } from "@feat/engineGames/storage/types";
import type { LeftGame } from "@feat/saves/storage/leftGame";
import { appLog } from "@shared/utils/logger";

import { type BallgameDb, getDb } from "@storage/db";
import { findStoredDocs } from "@storage/storedDocs";
import type { GameSaveSetup, StateSnapshot } from "@storage/types";

/**
 * A season game that was left before its end, kept so that it can go on. Every such game has its
 * own entry.
 *
 * They live in localStorage and not with the saves: season games must not show up in the saves
 * list or use one of its slots, and a page that is closing can only write synchronously.
 */
export interface SeasonGameProgress extends Pick<LeftGame, "engineGame"> {
  seed: string;
  setup: GameSaveSetup & { seasonGameId: string };
  stateSnapshot: StateSnapshot;
  /** The player went back to this save, so it takes the place of a game that was further. */
  chosen?: true;
  /** When it was kept. Only for the old engine: the database knows it for the new one. */
  updated?: number;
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

/** How far a kept game is. */
export const pitchOf = ({ stateSnapshot }: SeasonGameProgress): number =>
  stateSnapshot.state.pitchKey ?? 0;

/** Gives a game kept by an older version its own entry. */
const moveSingleGame = (): void => {
  const stored = localStorage.getItem(SINGLE_GAME_KEY);
  if (stored === null) return;
  const progress = parseProgress(stored);
  // Removed first, because there may be no room for the game twice.
  localStorage.removeItem(SINGLE_GAME_KEY);
  if (!progress) return;
  const id = progress.setup.seasonGameId;
  try {
    // A tab that still runs the older version may have written after the first move.
    const moved = parseProgress(localStorage.getItem(KEY_PREFIX + id));
    if (!moved || pitchOf(moved) < pitchOf(progress)) {
      localStorage.setItem(KEY_PREFIX + id, stored);
    }
    if (localStorage.getItem(LAST_GAME_KEY) === "true") localStorage.setItem(LAST_GAME_KEY, id);
  } catch (err) {
    localStorage.setItem(SINGLE_GAME_KEY, stored);
    throw err;
  }
};

/**
 * Games on the new engine whose note could not be written. The database has them, so they can go
 * on while this page is open, and the next one finds them again.
 */
const unwritten = new Map<string, SeasonGameProgress>();

/** A note from before the game moved to the new engine would send it back there. */
const dropOldNote = (seasonGameId: string): void => {
  try {
    const noted = parseProgress(localStorage.getItem(KEY_PREFIX + seasonGameId));
    if (noted && !noted.engineGame) localStorage.removeItem(KEY_PREFIX + seasonGameId);
  } catch {
    // Storage is blocked, so there is no note either.
  }
};

/**
 * A game that couldn't move to the new engine goes on on the old one. What the player chose holds
 * until it does move.
 */
const isStillChosen = ({ engineGame, setup }: SeasonGameProgress): boolean =>
  !engineGame &&
  parseProgress(localStorage.getItem(KEY_PREFIX + setup.seasonGameId))?.chosen === true;

/** @returns False when there was no room for it, or storage is blocked. */
export const writeSeasonGameProgress = (progress: SeasonGameProgress): boolean => {
  const { seasonGameId } = progress.setup;
  unwritten.delete(seasonGameId);
  try {
    moveSingleGame();
    const note = isStillChosen(progress) ? { ...progress, chosen: true } : { ...progress };
    if (!progress.engineGame) note.updated = Date.now();
    localStorage.setItem(KEY_PREFIX + seasonGameId, JSON.stringify(note));
    localStorage.setItem(LAST_GAME_KEY, seasonGameId);
    return true;
  } catch (err) {
    appLog.warn("[seasonGameProgress] could not keep the season game:", err);
    if (progress.engineGame) {
      unwritten.set(seasonGameId, progress);
      dropOldNote(seasonGameId);
    }
    return false;
  }
};

export const clearSeasonGameProgress = (seasonGameId: string): void => {
  unwritten.delete(seasonGameId);
  try {
    moveSingleGame();
    localStorage.removeItem(KEY_PREFIX + seasonGameId);
  } catch (err) {
    appLog.warn("[seasonGameProgress] could not drop the season game:", err);
  }
};

const markLastSeasonGame = (seasonGameId: string): void => {
  try {
    localStorage.setItem(LAST_GAME_KEY, seasonGameId);
  } catch {
    // Then a plain "continue" opens nothing. The season's pages still do.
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
  const kept = unwritten.get(seasonGameId);
  if (kept) return kept;
  try {
    moveSingleGame();
    return parseProgress(localStorage.getItem(KEY_PREFIX + seasonGameId));
  } catch {
    return null;
  }
};

export const keptSeasonGameIds = (): string[] => {
  try {
    moveSingleGame();
  } catch {
    // It stays where it is, and is found when it is opened.
  }
  return Object.keys(localStorage)
    .filter((key) => key.startsWith(KEY_PREFIX))
    .map((key) => key.slice(KEY_PREFIX.length));
};

/** Live league games in the new engine's database, which has them also after a crash. */
const liveEngineGames = async (db: BallgameDb): Promise<EngineGameRecord[]> =>
  (await findStoredDocs<EngineGameRecord>(db.engineGames, { status: "live" })).filter(
    ({ seasonGameId }) => seasonGameId !== "",
  );

/** When each league game that was left before its end was last played, by its id. */
export const keptSeasonGameTimes = async (db: BallgameDb): Promise<Map<string, number>> => {
  const times = new Map<string, number>();
  for (const id of keptSeasonGameIds()) times.set(id, readSeasonGameProgress(id)?.updated ?? 0);
  for (const { id, updated } of await liveEngineGames(db)) times.set(id, updated);
  return times;
};

const writeNoteOf = ({ id, body }: EngineGameRecord): void => {
  const { view, setup, seed, name = "", createdAt = 0 } = body.app;
  if (!view || !setup || seed === undefined) return;
  writeSeasonGameProgress({
    seed,
    setup: { ...setup, seasonGameId: id },
    stateSnapshot: { state: view, rngState: null },
    engineGame: { game: body.game, stored: true, name, createdAt },
  });
};

/** Noting a game doesn't make it the last one played. */
const markAsBefore = (last: string | null): void => {
  if (last === null) markOtherGameStarted();
  else markLastSeasonGame(last);
};

/** Notes the league games on the new engine that are kept, where no note is as far as the game. */
export const noteKeptEngineGames = async (db: BallgameDb): Promise<void> => {
  const open: EngineGameRecord[] = [];
  for (const game of await liveEngineGames(db)) {
    if (await isSeasonGameOpen(game.id, async () => db)) open.push(game);
  }
  const last = lastSeasonGameId();
  let hasNoted = false;
  for (const record of open) {
    const { id, body } = record;
    const { view, setup, seed } = body.app;
    if (!view || !setup || seed === undefined) continue;
    const noted = readSeasonGameProgress(id);
    if (noted && (noted.chosen || pitchOf(noted) >= view.pitchKey)) continue;
    writeNoteOf(record);
    hasNoted = true;
  }
  if (hasNoted) markAsBefore(last);
};

/** Notes one that has just been stored, in the place of the note that is there. */
export const noteEngineGame = (record: EngineGameRecord): void => {
  const last = lastSeasonGameId();
  writeNoteOf(record);
  markAsBefore(last);
};

/** Drops kept games that can't go on: they were finished another way, or their season ended. */
export const dropClosedSeasonGames = async (
  getDbFn: () => Promise<BallgameDb> = getDb,
): Promise<void> => {
  for (const id of keptSeasonGameIds()) {
    if (!(await isSeasonGameOpen(id, getDbFn))) clearSeasonGameProgress(id);
  }
  const db = await getDbFn();
  for (const { id } of await liveEngineGames(db)) {
    if (!(await isSeasonGameOpen(id, getDbFn))) await removeEngineGame(db, id);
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
