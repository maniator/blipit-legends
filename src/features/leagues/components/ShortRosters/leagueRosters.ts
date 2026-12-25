import { customTeamToDisplayName } from "@feat/customTeams/adapters/customTeamAdapter";
import { canPlay, playersShort } from "@feat/customTeams/shortRoster";
import { findPlayingTeams } from "@feat/league/storage/playingTeams";
import { storedRosters, storedTeams } from "@feat/league/storage/storedTeams";

import { getDb } from "@storage/db";
import type { TeamRoster } from "@storage/types";

/** A team that is about to start a season, with the players it has now. */
export interface LeagueRoster {
  id: string;
  name: string;
  updatedAt: string;
  roster: TeamRoster;
}

/** Whether a team would be better off, or can only play at all, with more players. */
export const needsPlayers = ({ roster }: Pick<LeagueRoster, "roster">): boolean =>
  playersShort(roster) > 0 || !canPlay(roster);

/**
 * The teams of a season that is about to start. Empty when it can't start at all, because a team was
 * deleted or is playing somewhere else: that comes first, and starting it says so.
 */
export async function leagueRosters(teamIds: string[]): Promise<LeagueRoster[]> {
  const db = await getDb();
  const [teams, rosters, { problem }] = await Promise.all([
    storedTeams(db, teamIds),
    storedRosters(db, teamIds),
    findPlayingTeams(db, teamIds),
  ]);
  if (problem || teamIds.some((id) => !teams.has(id))) return [];
  return teamIds.map((id) => {
    const team = teams.get(id)!;
    return {
      id,
      name: customTeamToDisplayName(team),
      updatedAt: team.updatedAt,
      roster: rosters.get(id)!,
    };
  });
}
