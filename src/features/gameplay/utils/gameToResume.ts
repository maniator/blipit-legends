import {
  isSeasonGameOpen,
  lastSeasonGameId,
  readSeasonGameProgress,
} from "@feat/leagues/storage/seasonGameProgress";
import { leagueGameIdOfSave } from "@feat/leagues/utils/leagueSave";
import { type LeftGame, readLeftGame, type ResumableGame } from "@feat/saves/storage/leftGame";
import { SaveStore } from "@feat/saves/storage/saveStore";
import { readStartedGame } from "@feat/saves/storage/startedGame";
import { getSeed } from "@shared/utils/rng";

import type { SaveRecord } from "@storage/types";

/** The game that Resume goes on with, for the button that says so. */
export interface GameInWaiting {
  isLeagueGame: boolean;
  /** The visitors and the home team, or null where only ids are known, as in old saves. */
  teams: [away: string, home: string] | null;
}

const named = ([away, home]: readonly (string | undefined)[] = []): GameInWaiting["teams"] =>
  away && home && ![away, home].some((label) => label.startsWith("ct_")) ? [away, home] : null;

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

/** What the game page, opened without choosing a game, would go on with, if anything. */
export const findGameToResume = async (): Promise<GameInWaiting | null> => {
  const started = readStartedGame()?.setup;
  if (started) {
    const { awayTeamLabel, homeTeamLabel, seasonGameId } = started;
    return { isLeagueGame: Boolean(seasonGameId), teams: named([awayTeamLabel, homeTeamLabel]) };
  }
  const left = readLeftGame();
  const seasonGameId = left ? null : lastSeasonGameId();
  if (seasonGameId !== null) {
    const game = readSeasonGameProgress(seasonGameId);
    if (game === null || !(await isSeasonGameOpen(seasonGameId))) return null;
    return { isLeagueGame: true, teams: named(game.stateSnapshot?.state.teamLabels) };
  }
  // A game on the new engine goes on without a save, unless it had one that was deleted.
  const needsNoSave = left?.engineGame?.stored === false;
  const game = needsNoSave ? left : findMatchedSave(await SaveStore.listSaves(), left);
  const state = game?.stateSnapshot?.state;
  if (!state || state.gameOver) return null;
  return { isLeagueGame: false, teams: named(state.teamLabels) };
};

export const hasGameToResume = async (): Promise<boolean> => (await findGameToResume()) !== null;
