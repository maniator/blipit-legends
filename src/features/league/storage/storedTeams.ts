import { readStored } from "@feat/league/utils/seasonLock";

import type { BallgameDb } from "@storage/db";
import type { TeamRecord } from "@storage/types";

/**
 * Which of these teams are still stored. Read from the disk, because this tab doesn't hear of a
 * team that was deleted in another one.
 */
export async function storedTeamIds(db: BallgameDb, teamIds: string[]): Promise<Set<string>> {
  const teams = await readStored<TeamRecord>(db.teams, { id: { $in: [...new Set(teamIds)] } });
  return new Set(teams.map(({ id }) => id));
}
