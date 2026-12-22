import type { SeasonGameRecord } from "@feat/league/storage/types";
import { deriveStandings } from "@feat/league/utils/deriveStandings";

import type { BallgameDb } from "@storage/db";

/**
 * Marks an active season complete and records its champion once every game has
 * been played, however the last one was played (simulated, managed or watched).
 *
 * The champion is the standings leader. `deriveStandings` sorts by winPct, then run
 * differential, then seasonTeamId, so the result is the same on every run.
 *
 * Safe to call at any time: it writes nothing while games are pending or when the
 * season is no longer active.
 *
 * @returns Whether the season has no games left to play.
 */
export async function completeSeasonIfFinished(db: BallgameDb, seasonId: string): Promise<boolean> {
  // Called after every game, so look for one unplayed game before loading them all.
  const pending = await db.seasonGames
    .findOne({ selector: { seasonId, status: { $in: ["scheduled", "in_progress"] } } })
    .exec();
  if (pending) return false;

  const seasonDoc = await db.seasons.findOne(seasonId).exec();
  if (seasonDoc?.status !== "active") return true;

  const gameDocs = await db.seasonGames.find({ selector: { seasonId } }).exec();
  const teamDocs = await db.seasonTeams.find({ selector: { seasonId } }).exec();
  const standings = deriveStandings(
    gameDocs.map((d) => d.toJSON() as unknown as SeasonGameRecord),
    teamDocs.map((d) => d.id),
  );
  await seasonDoc.patch({
    status: "complete",
    completedAt: Date.now(),
    championTeamId: standings[0]?.seasonTeamId ?? null,
  });
  return true;
}
