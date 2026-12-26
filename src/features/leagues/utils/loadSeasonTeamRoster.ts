import { populateRoster } from "@feat/customTeams/storage/customTeamRosterPersistence";
import type { SeasonTeamRecord } from "@feat/league/storage/types";

import type { BallgameDb } from "@storage/db";
import type { TeamRecord, TeamRoster, TeamWithRoster } from "@storage/types";

type RosterSnapshot = Partial<TeamRecord> & Partial<Omit<TeamRoster, "schemaVersion">>;

/**
 * Returns a season team with its players as they were locked in when the season began.
 *
 * Seasons from before snapshots held a lineup use the team as it is now. Null when that
 * team no longer exists.
 */
export async function loadSeasonTeamRoster(
  db: BallgameDb,
  seasonTeam: SeasonTeamRecord,
): Promise<TeamWithRoster | null> {
  const { lineup, bench, pitchers, ...team } = seasonTeam.rosterSnapshot as RosterSnapshot;
  if (lineup?.length && pitchers?.length) {
    return {
      ...team,
      id: seasonTeam.customTeamId,
      roster: { schemaVersion: 1, lineup, bench: bench ?? [], pitchers },
    } as TeamWithRoster;
  }

  const doc = await db.teams.findOne(seasonTeam.customTeamId).exec();
  return doc ? populateRoster(db, doc.toJSON() as unknown as TeamRecord) : null;
}
