import {
  isSeasonGameOpen,
  lastSeasonGameId,
  readSeasonGameProgress,
} from "@feat/leagues/storage/seasonGameProgress";
import { leagueGameIdOfSave } from "@feat/leagues/utils/leagueSave";
import { type LeftGame, readLeftGame } from "@feat/saves/storage/leftGame";
import { SaveStore } from "@feat/saves/storage/saveStore";
import { readStartedGame } from "@feat/saves/storage/startedGame";
import { getSeed } from "@shared/utils/rng";

import type { SaveRecord } from "@storage/types";

/** What it takes to continue a game: a save, or a season game with an empty id. */
export type ResumableGame = Pick<
  SaveRecord,
  "id" | "seed" | "setup" | "stateSnapshot" | "onNewEngine"
> &
  Partial<Pick<LeftGame, "engineGame"> & Pick<SaveRecord, "name">>;

/** A save of a league game needs a look at its season first, so it opens only when it is picked. */
export const canResume = (save: SaveRecord): boolean =>
  save.stateSnapshot != null && leagueGameIdOfSave(save) === null;

/**
 * Finds the game to continue: the one this tab was playing, else a seed+snapshot match, else any
 * snapshot.
 */
export const findMatchedSave = (
  saves: SaveRecord[],
  left: LeftGame | null,
): ResumableGame | null => {
  const leftSave = left && saves.find(({ id }) => id === left.id);
  // The save is only ahead when the game went on somewhere else.
  if (leftSave) return leftSave.progressIdx > left.progressIdx ? leftSave : left;
  const currentSeed = getSeed()?.toString(36);
  let anySnapshot: SaveRecord | null = null;
  for (const s of saves) {
    if (!canResume(s)) continue;
    if (currentSeed != null && s.seed === currentSeed) return s; // best match
    if (anySnapshot == null) anySnapshot = s; // first snapshot fallback
  }
  return anySnapshot;
};

/** Whether the game page, opened without choosing a game, would go on with an unfinished one. */
export const hasGameToResume = async (): Promise<boolean> => {
  if (readStartedGame()) return true;
  const left = readLeftGame();
  const seasonGameId = left ? null : lastSeasonGameId();
  if (seasonGameId !== null) {
    const game = readSeasonGameProgress(seasonGameId);
    return game !== null && (await isSeasonGameOpen(seasonGameId));
  }
  // A game on the new engine goes on without a save, unless it had one that was deleted.
  const needsNoSave = left?.engineGame?.stored === false;
  const game = needsNoSave ? left : findMatchedSave(await SaveStore.listSaves(), left);
  return game?.stateSnapshot != null && !game.stateSnapshot.state.gameOver;
};
