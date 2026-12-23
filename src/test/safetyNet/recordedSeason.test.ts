/**
 * One whole league, created and played by the app's own code and saved in its database, must come
 * out the same while that code moves. recordedLeagues.test.ts covers the rules for many more seeds,
 * but not how the app puts them together.
 *
 * recordedSeason.txt has one line per saved row. To record it again, see recordedLeagues.test.ts.
 */
import type { HeadlessGameOptions } from "@feat/gameplay/sim/headless";
import { LeagueStore } from "@feat/league/storage/leagueStore";
import path from "path";
import { afterAll, expect, it, vi } from "vitest";

import { _resetDbSingletonForTests, type DbCollections, getDb } from "@storage/db";

vi.mock("@feat/gameplay/engineAdapter", async (importActual) => ({
  ...(await importActual<typeof import("@feat/gameplay/engineAdapter")>()),
  runNewEngineGameSim: async (options: HeadlessGameOptions) =>
    (await import("./madeUpGame")).playMadeUpGame(options),
}));

vi.mock("@storage/generateId", async (importActual) => {
  let made = 0;
  const numbered = (prefix: string) => () => `${prefix}_${String(++made).padStart(3, "0")}`;
  return {
    ...(await importActual<typeof import("@storage/generateId")>()),
    generateTeamId: numbered("ct"),
    generateSeasonId: numbered("s"),
    generateSeasonTeamId: numbered("st"),
    generateSeasonGameId: numbered("sg"),
  };
});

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

afterAll(_resetDbSingletonForTests);

it("creates, plays and saves the same season", async () => {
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
  await expect(
    ["# Created", ...created, "", "# New or changed when finished", ...changed, ""].join("\n"),
  ).toMatchFileSnapshot(path.join(__dirname, "recordedSeason.txt"));
}, 60_000);
