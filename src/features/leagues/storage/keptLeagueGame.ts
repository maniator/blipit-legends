/**
 * Which league game was left before its end, for the pages around it.
 *
 * The only place where pages ask this. Today one game is kept, in localStorage. Games of the new
 * engine are to be kept in the engineGames collection, one per league game.
 */
import { forgetLeftGame, readLeftGame } from "@feat/saves/storage/leftGame";
import { forgetStartedGame } from "@feat/saves/storage/startedGame";

import {
  readSeasonGameProgress,
  wasSeasonGameLast,
  writeSeasonGameProgress,
} from "./seasonGameProgress";

/**
 * The league game that a plain "continue" would open, or null if another game was played since.
 * What this tab was playing counts before what another tab played last.
 */
export const lastLeagueGameId = (): string | null =>
  readLeftGame() === null && wasSeasonGameLast()
    ? (readSeasonGameProgress()?.setup.seasonGameId ?? null)
    : null;

/**
 * Makes this league game the one that `Game` continues when it gets no setup, exactly as it was
 * left: also who was managed, and whether Manager Mode was on.
 *
 * @returns False when the game was never begun, or is no longer kept.
 */
export const continueLeagueGame = (seasonGameId: string): boolean => {
  const kept = readSeasonGameProgress();
  if (kept?.setup.seasonGameId !== seasonGameId) return false;
  writeSeasonGameProgress(kept);
  // `Game` would prefer another game that this tab was playing.
  forgetStartedGame();
  forgetLeftGame();
  return true;
};
