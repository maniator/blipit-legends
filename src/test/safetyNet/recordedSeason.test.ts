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

import { _resetDbSingletonForTests } from "@storage/db";

import { playAndDescribe } from "./playRecordedSeason";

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

afterAll(_resetDbSingletonForTests);

it("creates, plays and saves the same season", async () => {
  const { id } = await LeagueStore.quickStart({
    seasonName: "Quick Start Season",
    masterSeed: "recorded-season",
    dhEnabled: true,
    autogenOptions: { count: 8, theme: "classic", parity: "mixed" },
  });
  await expect(await playAndDescribe(id)).toMatchFileSnapshot(
    path.join(__dirname, "recordedSeason.txt"),
  );
}, 60_000);
