import { isSeasonOver, pickChampion } from "@blipit/league";
import { reportLeagueFinished } from "@feat/league/analytics/leagueReports";
import type { SeasonGameRecord, SeasonRecord } from "@feat/league/storage/types";
import { patchStored, readStored } from "@feat/league/utils/seasonLock";

import type { BallgameDb } from "@storage/db";

/**
 * Marks an active season complete and records its champion once every game,
 * its final included, has been played, however the last one was played (simulated, managed or watched).
 *
 * Safe to call at any time: it writes nothing while games are pending or when the
 * season is no longer active.
 *
 * @param storedGames The season's games, for a caller that has just read them with `readStored`.
 * @returns Whether the season has no games left to play.
 */
export async function completeSeasonIfFinished(
  db: BallgameDb,
  seasonId: string,
  storedGames?: SeasonGameRecord[],
): Promise<boolean> {
  // From the disk: a champion must not be picked without the games another tab played.
  const games = storedGames ?? (await readStored<SeasonGameRecord>(db.seasonGames, { seasonId }));
  const seasonDoc = await db.seasons.findOne(seasonId).exec();
  if (!isSeasonOver(games, seasonDoc ?? {})) return false;
  if (!seasonDoc) return true;

  const teamDocs = await db.seasonTeams.find({ selector: { seasonId } }).exec();
  const isFirst = await patchStored<SeasonRecord>(
    seasonDoc,
    {
      status: "complete",
      completedAt: Date.now(),
      championTeamId: pickChampion(
        games,
        teamDocs.map((d) => d.id),
        seasonDoc,
      ),
    },
    ({ status }) => status === "active",
  );
  if (isFirst) reportLeagueFinished(seasonDoc);
  return true;
}
