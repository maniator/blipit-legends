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
/** The first one is drawn, which only made-up games can be. */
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

/**
 * Creates a league with the app's own code, plays it to the end, and returns every row that was
 * saved on the way as text.
 */
export async function playRecordedSeason(): Promise<string> {
  const { id } = await LeagueStore.quickStart({
    seasonName: "Quick Start Season",
    masterSeed: "recorded-season",
    dhEnabled: true,
    autogenOptions: { count: 8, theme: "classic", parity: "mixed" },
  });
  const created = await savedRows();
  for (let day = 0; day < DAYS_IN_SEASON; day++) await LeagueStore.simulateNextDay(id);
  const final = await LeagueStore.playAhead({ seasonId: id, withPlayoffs: true });
  expect(final.gamesSimulated).toBe(GAMES_IN_FINAL);
  const finished = await savedRows();

  const before = new Set(created);
  const changed = finished.filter((line) => !before.has(line));
  return ["# Created", ...created, "", "# New or changed when finished", ...changed, ""].join("\n");
}
