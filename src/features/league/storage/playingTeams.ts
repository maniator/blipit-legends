import { seasonByPlayingTeam } from "@blipit/league";
import { customTeamToDisplayName } from "@feat/customTeams/adapters/customTeamAdapter";
import { storedTeams } from "@feat/league/storage/storedTeams";
import type { SeasonRecord } from "@feat/league/storage/types";
import { playingTeamsReason } from "@feat/league/utils/playingTeams";
import { readStored } from "@feat/league/utils/seasonLock";

import type { BallgameDb } from "@storage/db";

/** The teams among these that are playing in a season already, and the sentence that says so. */
export async function findPlayingTeams(
  db: BallgameDb,
  teamIds: string[],
): Promise<{ playingIds: string[]; problem: string | null }> {
  // From the disk, because another tab may have started a season.
  const active = await readStored<SeasonRecord>(db.seasons, { status: "active" });
  const seasonOf = seasonByPlayingTeam(active);
  const playingIds = teamIds.filter((id) => seasonOf.has(id));
  const teams = await storedTeams(db, playingIds);
  const problem = playingTeamsReason(
    playingIds.map((id) => {
      const team = teams.get(id);
      return {
        name: team ? customTeamToDisplayName(team) : "A deleted team",
        seasonName: seasonOf.get(id)!.name,
      };
    }),
  );
  return { playingIds, problem };
}
