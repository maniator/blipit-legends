import "fake-indexeddb/auto";

import { makeCustomTeamStore } from "@feat/customTeams/storage/customTeamStore";
import { generateLeagueTeams } from "@feat/league/autogen/generateLeagueTeams";
import { appLog } from "@shared/utils/logger";
import { getRxStorageMemory } from "rxdb/plugins/storage-memory";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { BallgameDb } from "@storage/db";
import * as ids from "@storage/generateId";
import { createTestDb } from "@test/helpers/db";

import { makeLeagueStore, type QuickStartInput } from "./leagueStore";

const quickStart: QuickStartInput = {
  masterSeed: "same-seed-retry",
  dhEnabled: true,
  autogenOptions: { count: 8, theme: "classic", parity: "balanced" },
};

let db: BallgameDb;
let store: ReturnType<typeof makeLeagueStore>;

beforeEach(async () => {
  db = await createTestDb(getRxStorageMemory());
  store = makeLeagueStore(() => Promise.resolve(db));
});

afterEach(async () => {
  vi.restoreAllMocks();
  await db.close();
});

async function counts() {
  return {
    teams: await db.teams.count().exec(),
    players: await db.players.count().exec(),
    snapshots: await db.seasonTeams.count().exec(),
    games: await db.seasonGames.count().exec(),
    fatigue: await db.seasonPlayerState.count().exec(),
    seasons: await db.seasons.count().exec(),
  };
}

const empty = { teams: 0, players: 0, snapshots: 0, games: 0, fatigue: 0, seasons: 0 };
const complete = { teams: 8, players: 160, snapshots: 8, games: 56, fatigue: 64, seasons: 1 };

function generateFillIns(count: number) {
  return generateLeagueTeams({
    count,
    theme: "classic",
    parity: "balanced",
    masterSeed: quickStart.masterSeed,
    autogenSubSeed: "mixed",
    rosterMinimums: { lineup: 9, bench: 3, startingPitchers: 5, reliefPitchers: 3 },
  });
}

describe("season creation rollback", () => {
  it("leaves no generated teams when scheduling fails before enrollment", async () => {
    await expect(
      store.quickStart({
        ...quickStart,
        autogenOptions: { ...quickStart.autogenOptions, count: 3 },
      }),
    ).rejects.toThrow("not evenly divisible");
    expect(await counts()).toEqual(empty);
    await store.quickStart(quickStart);
    expect(await counts()).toEqual(complete);
  });

  it("rolls back a failed Quick Start header write and retries without duplicated rosters", async () => {
    const failure = new Error("header write failed");
    vi.spyOn(db.seasons, "bulkInsert").mockRejectedValueOnce(failure);
    await expect(store.quickStart(quickStart)).rejects.toBe(failure);
    expect(await counts()).toEqual(empty);
    await store.quickStart(quickStart);
    expect(await counts()).toEqual(complete);
  });

  it("keeps a selected team's roster and other memberships while retrying mixed setup", async () => {
    const generatedTeams = generateFillIns(7);
    const teams = makeCustomTeamStore(() => Promise.resolve(db));
    const selected = await teams.createCustomTeam(generatedTeams[0]);
    await (await db.teams.findOne(selected).exec())!.patch({ activeLeagueIds: ["old"] });
    const original = await teams.getCustomTeam(selected);
    const teamIds = [selected, ...generatedTeams.map(({ id }) => id)];
    const input = {
      name: "Mixed season",
      masterSeed: quickStart.masterSeed,
      preset: "mini" as const,
      seasonLength: "sprint" as const,
      leagues: [{ id: "lg", name: "Mixed", teamIds, dhEnabled: true }],
      generatedTeams,
      userCustomTeamId: selected,
    };
    vi.spyOn(db.seasons, "bulkInsert").mockImplementationOnce(async () => {
      const team = (await db.teams.findOne(selected).exec())!;
      await team.patch({ activeLeagueIds: [...team.activeLeagueIds!, "concurrent"] });
      throw new Error("write interrupted");
    });
    await expect(store.createSeason(input)).rejects.toThrow("write interrupted");
    expect(await counts()).toEqual({ ...empty, teams: 1, players: 20 });
    expect(await teams.getCustomTeam(selected)).toEqual({
      ...original,
      activeLeagueIds: ["old", "concurrent"],
    });

    const season = await store.createSeason(input);
    expect(await counts()).toEqual(complete);
    expect((await teams.getCustomTeam(selected))?.activeLeagueIds).toEqual([
      "old",
      "concurrent",
      season.id,
    ]);
    expect((await teams.getCustomTeam(generatedTeams[0].id))?.name).toBe(
      `${generatedTeams[0].name} 2`,
    );
  });

  it("rejects a partial bulk insert and only removes rows this attempt inserted", async () => {
    const insert = db.seasonGames.bulkInsert.bind(db.seasonGames);
    vi.spyOn(db.seasonGames, "bulkInsert").mockImplementationOnce(async (rows) => {
      await db.seasonGames.insert({ ...rows[0], seasonId: "other" });
      return insert(rows);
    });
    await expect(store.quickStart(quickStart)).rejects.toThrow("seasonGames");
    expect(await counts()).toEqual({ ...empty, games: 1 });
    expect((await db.seasonGames.findOne().exec())?.seasonId).toBe("other");
    await store.quickStart(quickStart);
    expect(await counts()).toEqual({ ...complete, games: complete.games + 1 });
  });

  it("keeps a generated roster enrolled by another season while setup was pending", async () => {
    let adoptedId: string | undefined;
    vi.spyOn(db.seasons, "bulkInsert").mockImplementationOnce(async ([season]) => {
      adoptedId = season.leagues[0].teamIds[0];
      const adopted = (await db.teams.findOne(adoptedId).exec())!;
      await adopted.patch({ activeLeagueIds: [season.id, "another-season"] });
      throw new Error("interrupted");
    });
    await expect(store.quickStart(quickStart)).rejects.toThrow("interrupted");
    expect(await counts()).toEqual({ ...empty, teams: 1, players: 20 });
    const retained = (await db.teams.findOne().exec())!;
    expect(retained.id).toBe(adoptedId);
    expect(retained.activeLeagueIds).toEqual(["another-season"]);
    expect(await db.players.count({ selector: { teamId: retained.id } }).exec()).toBe(20);
  });

  it("rejects stale wizard selections and excludes teams outside the enrollment list", async () => {
    const generatedTeams = generateFillIns(1);
    const input = {
      name: "Mixed",
      masterSeed: quickStart.masterSeed,
      preset: "mini" as const,
      seasonLength: "sprint" as const,
      generatedTeams,
      leagues: [{ id: "lg", name: "Mixed", teamIds: ["gone"], dhEnabled: true }],
    };
    await expect(store.createSeason(input)).rejects.toThrow("must be enrolled");
    expect(await counts()).toEqual(empty);
    input.leagues[0].teamIds.push(generatedTeams[0].id);
    await expect(store.createSeason(input)).rejects.toThrow("gone is no longer available");
    expect(await counts()).toEqual(empty);
  });

  it("never overwrites an existing season on an ID collision", async () => {
    const first = await store.quickStart(quickStart);
    vi.spyOn(ids, "generateSeasonId").mockReturnValueOnce(first.id);
    await expect(store.quickStart({ ...quickStart, masterSeed: "different" })).rejects.toThrow();
    expect(await counts()).toEqual(complete);
    expect(await store.getActiveSeason()).toEqual(first);
  });

  it.each([false, true])(
    "bounds rollback retries and retains the write error (persistent=%s)",
    async (persistent) => {
      const failure = new Error("write failed");
      const cleanup = new Error("cleanup failed");
      const log = vi.spyOn(appLog, "error").mockImplementation(() => {});
      vi.spyOn(db.seasons, "bulkInsert").mockRejectedValueOnce(failure);
      const remove = vi.spyOn(db.seasonPlayerState, "bulkRemove");
      if (persistent) remove.mockRejectedValue(cleanup);
      else remove.mockRejectedValueOnce(cleanup);
      await expect(store.quickStart(quickStart)).rejects.toBe(failure);
      expect(remove).toHaveBeenCalledTimes(2);
      expect(log).toHaveBeenCalledWith(expect.stringContaining("seasonPlayerState"), cleanup);
      expect(await counts()).toEqual({ ...empty, fatigue: persistent ? complete.fatigue : 0 });
    },
  );
});
