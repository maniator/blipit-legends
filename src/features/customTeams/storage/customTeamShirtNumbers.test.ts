/** Every way onto a team must leave everybody with a saved number that nobody else there wears. */
import { generateLeagueTeams } from "@feat/league/autogen/generateLeagueTeams";
import { getRxStorageMemory } from "rxdb/plugins/storage-memory";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import type { BallgameDb } from "@storage/db";
import { generateTeamId } from "@storage/generateId";
import type { TeamPlayer, TeamWithRoster } from "@storage/types";
import { makePlayer, makeTeam } from "@test/helpers/customTeams";
import { createTestDb } from "@test/helpers/db";

import { exportCustomPlayer, exportCustomTeams } from "./customTeamExportImport";
import { makeCustomTeamStore } from "./customTeamStore";
import { saveGeneratedTeams } from "./generatedTeams";

let db: BallgameDb;
let store: ReturnType<typeof makeCustomTeamStore>;

beforeEach(async () => {
  db = await createTestDb(getRxStorageMemory());
  store = makeCustomTeamStore(() => Promise.resolve(db));
});

afterEach(async () => {
  await db.close();
});

const batter = (name: string, jerseyNumber?: number | null) =>
  makePlayer({ id: `pl_${name}`, name, jerseyNumber });

const create = (lineup: TeamPlayer[], name = "Home") =>
  store.createCustomTeam({ name, roster: { lineup, bench: [], pitchers: [] } });

const playersOf = ({ roster }: TeamWithRoster): TeamPlayer[] => [
  ...roster.lineup,
  ...(roster.bench ?? []),
  ...roster.pitchers,
];

const savedNumbers = async (teamId: string): Promise<Record<string, unknown>> => {
  const team = (await store.getCustomTeam(teamId))!;
  return Object.fromEntries(playersOf(team).map((p) => [p.name, p.jerseyNumber]));
};

const expectAllDifferent = (numbers: Record<string, unknown>) => {
  const values = Object.values(numbers);
  expect(values.every((n) => Number.isInteger(n))).toBe(true);
  expect(new Set(values).size).toBe(values.length);
};

describe("shirt numbers on saved teams", () => {
  it("are chosen for a new team, around the ones that were picked", async () => {
    const id = await create([batter("Ann"), batter("Bo", 7), batter("Cy", null), batter("Di", 0)]);
    const numbers = await savedNumbers(id);
    expect(numbers).toMatchObject({ Bo: 7, Di: 0 });
    expectAllDifferent(numbers);
  });

  it("are chosen for generated teams", async () => {
    const generated = generateLeagueTeams({
      count: 2,
      theme: "classic",
      parity: "balanced",
      masterSeed: "m",
      autogenSubSeed: "s",
      rosterMinimums: { lineup: 9, bench: 3, startingPitchers: 5, reliefPitchers: 3 },
      idFactory: { teamId: () => generateTeamId() },
    });
    for (const id of await saveGeneratedTeams(db, generated)) {
      const numbers = playersOf((await store.getCustomTeam(id))!).map((p) => p.jerseyNumber);
      expect(numbers).toHaveLength(20);
      expectAllDifferent(Object.fromEntries(numbers.entries()));
    }
  });

  it("stay when the roster is saved again without them", async () => {
    const id = await create([batter("Ann"), batter("Bo", 7)]);
    const before = await savedNumbers(id);
    await store.updateCustomTeam(id, { roster: { lineup: [batter("Bo"), batter("Ann")] } });
    expect(await savedNumbers(id)).toEqual(before);
  });

  it("change in the editor, also when two teammates swap", async () => {
    const id = await create([batter("Ann", 3), batter("Bo", 7)]);
    await store.updateCustomTeam(id, { roster: { lineup: [batter("Ann", 7), batter("Bo", 3)] } });
    expect(await savedNumbers(id)).toEqual({ Ann: 7, Bo: 3 });
  });

  it("go to whoever was on the team first when somebody new has the same one", async () => {
    const id = await create([batter("Ann", 24)]);
    await store.updateCustomTeam(id, { roster: { lineup: [batter("New", 24), batter("Ann")] } });
    const numbers = await savedNumbers(id);
    expect(numbers.Ann).toBe(24);
    expectAllDifferent(numbers);
  });
});

describe("shirt numbers of imports", () => {
  it.each([
    ["keeps a free number", 42, true],
    ["gets another when a teammate wears it", 24, false],
  ])("a player %s", async (_, number, keeps) => {
    const id = await create([batter("Ann", 24)]);
    const result = await store.importPlayer(id, exportCustomPlayer(batter("New", number)), "bench");
    const numbers = await savedNumbers(id);
    expect(numbers.Ann).toBe(24);
    expect(numbers.New === number).toBe(keeps);
    expectAllDifferent(numbers);
    // The editor shows what the import answers.
    expect(result).toMatchObject({ status: "success", jerseyNumber: numbers.New });
  });

  it("a team keeps its numbers, except for a clash or one that fits on no shirt", async () => {
    const lineup = [batter("Ann", 24), batter("Bo", 24), batter("Cy", 250), batter("Di", 5)];
    const team = makeTeam({ roster: { schemaVersion: 1, lineup, bench: [], pitchers: [] } });
    const { teams } = await store.importCustomTeams(exportCustomTeams([team]));
    const numbers = await savedNumbers(teams[0].id);
    expect(numbers).toMatchObject({ Ann: 24, Di: 5 });
    expect(numbers.Cy).toBeLessThan(100);
    expectAllDifferent(numbers);
  });

  it("a team that was exported comes back with the same numbers", async () => {
    const id = await create([batter("Ann"), batter("Bo", 7)]);
    const before = await savedNumbers(id);
    const file = await store.exportCustomTeams([id]);
    await store.deleteCustomTeam(id);
    const { teams } = await store.importCustomTeams(file);
    expect(await savedNumbers(teams[0].id)).toEqual(before);
  });
});
