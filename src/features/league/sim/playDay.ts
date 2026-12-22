import type { SeasonGameRecord } from "@feat/league/storage/types";
import { isSeasonActive } from "@feat/league/utils/seasonLock";
import { settleSeason } from "@feat/league/utils/settleSeason";
import { nanoid } from "nanoid";

import type { BallgameDb } from "@storage/db";

import { runHeadlessGame } from "./runHeadlessGame";

export interface PlayDayOptions {
  seasonId: string;
  gameDay: number;
  /** Aborting it stops after the game that is being played. */
  signal?: AbortSignal;
  onGamePlayed?: () => void;
}

export interface PlayDayResult {
  gamesSimulated: number;
  /** True when the season has no games left. */
  seasonComplete: boolean;
}

/**
 * Plays the games left on one day of a season, one after the other. Call it inside
 * `withSeasonLock`.
 *
 * The season is settled once, after the last game, and not after each one: no team plays twice
 * on a day, so none of these games needs what another one changes. It is settled also when
 * the day is cut short, and if the app closes first, opening the season does it.
 */
export async function playDay(
  db: BallgameDb,
  { seasonId, gameDay, signal, onGamePlayed }: PlayDayOptions,
): Promise<PlayDayResult> {
  const pending = await db.seasonGames
    .find({ selector: { seasonId, gameDay, status: { $in: ["scheduled", "in_progress"] } } })
    .exec();
  // The same order as in advanceToUserGame.
  const ids = pending.map(({ id }: SeasonGameRecord) => id).sort((a, b) => a.localeCompare(b));

  const claimToken = nanoid(12);
  let gamesSimulated = 0;
  let seasonComplete = false;
  try {
    for (const seasonGameId of ids) {
      // The season can be abandoned from another page while this is still running.
      if (signal?.aborted || !(await isSeasonActive(db, seasonId))) break;
      const { status } = await runHeadlessGame({ seasonGameId, claimToken, settleLater: true });
      if (status !== "completed") continue;
      gamesSimulated++;
      onGamePlayed?.();
    }
  } finally {
    seasonComplete = await settleSeason(db, seasonId);
  }
  return { gamesSimulated, seasonComplete };
}
