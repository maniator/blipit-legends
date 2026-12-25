import { readFileSync } from "node:fs";
import path from "node:path";

import type { BallgameDb } from "@storage/db";
import type { PlayerRecord, TeamRecord } from "@storage/types";

const RECORDED = path.join(__dirname, "../safetyNet/demoTeams-1.4.jsonl");

/** What version 1.4 saved on a new device: two teams of 17. */
export const oldDemoTeams = (): { teams: TeamRecord[]; players: PlayerRecord[] } => {
  const records = readFileSync(RECORDED, "utf8")
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line) as TeamRecord | PlayerRecord);
  return {
    teams: records.filter((record): record is TeamRecord => !("teamId" in record)),
    players: records.filter((record): record is PlayerRecord => "teamId" in record),
  };
};

/**
 * Puts them on a device. Until December 22, 2026 the players got random ids, so faces, numbers and
 * fielding differed from one device to the next: pass `rename` for such a device.
 */
export const installOldDemoTeams = async (
  db: BallgameDb,
  rename?: (player: PlayerRecord, i: number) => PlayerRecord,
): Promise<void> => {
  const { teams, players } = oldDemoTeams();
  await db.teams.bulkInsert(teams);
  await db.players.bulkInsert(rename ? players.map(rename) : players);
};
