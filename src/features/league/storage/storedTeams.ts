import { assembleRoster } from "@feat/customTeams/storage/customTeamPlayerDocs";
import { readStored } from "@feat/league/utils/seasonLock";

import type { BallgameDb } from "@storage/db";
import type { PlayerRecord, TeamRecord, TeamRoster } from "@storage/types";

const selectorFor = (key: string, teamIds: string[]) => ({ [key]: { $in: [...new Set(teamIds)] } });

/**
 * Those of these teams that are still stored, by id. Everything here is read from the disk, because
 * this tab doesn't hear of a team that another one changed or deleted.
 */
export async function storedTeams(
  db: BallgameDb,
  teamIds: string[],
): Promise<Map<string, TeamRecord>> {
  const teams = await readStored<TeamRecord>(db.teams, selectorFor("id", teamIds));
  return new Map(teams.map((team) => [team.id, team]));
}

/** Which of these teams are still stored. */
export async function storedTeamIds(db: BallgameDb, teamIds: string[]): Promise<Set<string>> {
  return new Set((await storedTeams(db, teamIds)).keys());
}

/** The rosters of these teams as they are saved now, by team id. Empty for a team without players. */
export async function storedRosters(
  db: BallgameDb,
  teamIds: string[],
): Promise<Map<string, TeamRoster>> {
  const players = await readStored<PlayerRecord & Record<string, unknown>>(
    db.players,
    selectorFor("teamId", teamIds),
  );
  // What the database adds for itself must not end up in a season's copy of a roster.
  const records = players.map(
    ({ _deleted, _rev, _meta, _attachments, ...player }) => player as unknown as PlayerRecord,
  );
  return new Map(
    teamIds.map((id) => [id, assembleRoster(records.filter(({ teamId }) => teamId === id))]),
  );
}
