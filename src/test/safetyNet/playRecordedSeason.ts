import { LeagueStore } from "@feat/league/storage/leagueStore";
import { expect } from "vitest";

import { type DbCollections, getDb } from "@storage/db";

const COLLECTIONS: (keyof DbCollections)[] = [
  "seasons",
  "teams",
  "seasonTeams",
  "seasonGames",
  "seasonPlayerState",
  "completedGames",
];
const DAYS_IN_SEASON = 14;
/** Nobody wins two in a row here. In the older season the first one is drawn, as made-up games can be. */
const GAMES_IN_FINAL = 3;
const TIMES = new Set(["createdAt", "updatedAt", "completedAt", "playedAt"]);

async function savedRows(): Promise<string[]> {
  const db = await getDb();
  const collections = await Promise.all(
    COLLECTIONS.map(async (collection) => {
      const docs = await db[collection].find().exec();
      const lines = docs.map((doc) =>
        JSON.stringify(doc.toJSON(), (key, value) => (TIMES.has(key) ? undefined : value)),
      );
      return lines.sort().map((line) => `${collection} ${line}`);
    }),
  );
  return collections.flat();
}

/** Plays a season to the end, and lists its saved rows before and after. */
export async function playAndDescribe(seasonId: string): Promise<string> {
  const created = await savedRows();
  for (let day = 0; day < DAYS_IN_SEASON; day++) await LeagueStore.simulateNextDay(seasonId);
  const final = await LeagueStore.playAhead({ seasonId, withPlayoffs: true });
  expect(final.gamesSimulated).toBe(GAMES_IN_FINAL);
  const finished = await savedRows();

  const before = new Set(created);
  const changed = finished.filter((line) => !before.has(line));
  return ["# Created", ...created, "", "# New or changed when finished", ...changed, ""].join("\n");
}
