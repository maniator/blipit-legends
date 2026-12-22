import type { SeasonGameRecord, SeasonRecord } from "@feat/league/storage/types";
import { deriveStandings } from "@feat/league/utils/deriveStandings";
import { patchStored, readStored } from "@feat/league/utils/seasonLock";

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
  // From the disk: a champion must not be picked without the games another tab played.
  const games = await readStored<SeasonGameRecord>(db.seasonGames, { seasonId });
  if (games.some(({ status }) => status !== "completed")) return false;

  const seasonDoc = await db.seasons.findOne(seasonId).exec();
  if (!seasonDoc) return true;

  const teamDocs = await db.seasonTeams.find({ selector: { seasonId } }).exec();
  const standings = deriveStandings(
    games,
    teamDocs.map((d) => d.id),
  );
  await patchStored<SeasonRecord>(
    seasonDoc,
    {
      status: "complete",
      completedAt: Date.now(),
      championTeamId: standings[0]?.seasonTeamId ?? null,
    },
    ({ status }) => status === "active",
  );
  return true;
}
