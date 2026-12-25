/**
 * A league that version 1.4 created, with 20 players a team, must be played to the very same end by
 * every later version. Its teams are made here as 1.4 made them.
 *
 * recordedSeason-1.4.txt was recorded by version 1.4 itself. Never record it again.
 */
import type { HeadlessGameOptions } from "@feat/gameplay/sim/headless";
import type { SeasonTeamsRecipe } from "@feat/league/autogen/generateSeasonTeams";
import path from "path";
import { afterAll, expect, it, vi } from "vitest";

import { _resetDbSingletonForTests } from "@storage/db";

import { playRecordedSeason } from "./playRecordedSeason";

vi.mock("@feat/gameplay/engineAdapter", async (importActual) => ({
  ...(await importActual<typeof import("@feat/gameplay/engineAdapter")>()),
  runNewEngineGameSim: async (options: HeadlessGameOptions) =>
    (await import("./madeUpGame")).playMadeUpGame(options),
}));

vi.mock("@feat/league/autogen/generateSeasonTeams", async () => {
  const { generateLeagueTeams } = await import("@feat/league/autogen/generateLeagueTeams");
  const { generateTeamId } = await import("@storage/generateId");
  return {
    generateSeasonTeams: (recipe: SeasonTeamsRecipe) =>
      generateLeagueTeams({
        ...recipe,
        version: 3,
        rosterMinimums: { lineup: 9, bench: 3, startingPitchers: 5, reliefPitchers: 3 },
        idFactory: { teamId: () => generateTeamId() },
      }),
  };
});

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

it("plays a league of version 1.4 to the same end", async () => {
  await expect(await playRecordedSeason()).toMatchFileSnapshot(
    path.join(__dirname, "recordedSeason-1.4.txt"),
  );
}, 60_000);
