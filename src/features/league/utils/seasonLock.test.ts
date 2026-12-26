import "fake-indexeddb/auto";

import { applySeasonGameResult } from "@feat/leagues/utils/applySeasonGameResult";
import { getRxStorageMemory } from "rxdb/plugins/storage-memory";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { BallgameDb } from "@storage/db";
import { createTestDb } from "@test/helpers/db";
import { makeGameSummary } from "@test/helpers/league";

import { patchAllStored } from "./seasonLock";

const SEASON_ID = "s_lock";
const TEAMS = ["st_1", "st_2", "st_3"];

let db: BallgameDb;

const winsByTeam = async () =>
  Object.fromEntries((await db.seasonTeams.find().exec()).map(({ id, wins }) => [id, wins]));

const setWins = (wins: Record<string, number>) =>
  new Map(Object.entries(wins).map(([id, value]) => [id, { wins: value }]));

beforeEach(async () => {
  db = await createTestDb(getRxStorageMemory());
  await db.seasonTeams.bulkInsert(
    TEAMS.map((id) => ({
      id,
      seasonId: SEASON_ID,
      customTeamId: `ct_${id}`,
      leagueId: "lg",
      rosterSnapshot: {},
      wins: 0,
      losses: 0,
      ties: 0,
      runDifferential: 0,
    })),
  );
});

afterEach(() => db.close());

describe("patchAllStored", () => {
  it("writes all documents at once and leaves the others alone", async () => {
    const write = vi.spyOn(db.seasonTeams.storageInstance, "bulkWrite");

    const written = await patchAllStored(db.seasonTeams, setWins({ st_1: 4, st_2: 5 }));

    expect(written).toEqual(["st_1", "st_2"]);
    expect(await winsByTeam()).toEqual({ st_1: 4, st_2: 5, st_3: 0 });
    expect(write).toHaveBeenCalledTimes(1);
  });

  it("asks onlyIf about each document", async () => {
    await patchAllStored(db.seasonTeams, setWins({ st_1: 9 }));

    const written = await patchAllStored(
      db.seasonTeams,
      setWins({ st_1: 1, st_2: 1 }),
      ({ wins }) => wins === 0,
    );

    expect(written).toEqual(["st_2"]);
    expect(await winsByTeam()).toEqual({ st_1: 9, st_2: 1, st_3: 0 });
  });

  it("tries again only for a document that another tab wrote to in between", async () => {
    const { storageInstance } = db.seasonTeams;
    const read = storageInstance.findDocumentsById.bind(storageInstance);
    vi.spyOn(storageInstance, "findDocumentsById").mockImplementationOnce(async (...args) => {
      const beforeTheOtherTab = await read(...args);
      await patchAllStored(db.seasonTeams, new Map([["st_1", { losses: 7 }]]));
      return beforeTheOtherTab;
    });
    const write = vi.spyOn(storageInstance, "bulkWrite");

    const written = await patchAllStored(db.seasonTeams, setWins({ st_1: 4, st_2: 5 }));

    expect(written.sort()).toEqual(["st_1", "st_2"]);
    expect(await winsByTeam()).toEqual({ st_1: 4, st_2: 5, st_3: 0 });
    // The other tab's change is still there.
    expect((await db.seasonTeams.findOne("st_1").exec())?.losses).toBe(7);
    expect(write.mock.calls.map(([rows]) => rows.length)).toEqual([1, 2, 1]);
  });

  it("asks onlyIf again when another tab was first", async () => {
    const { storageInstance } = db.seasonTeams;
    const read = storageInstance.findDocumentsById.bind(storageInstance);
    vi.spyOn(storageInstance, "findDocumentsById").mockImplementationOnce(async (...args) => {
      const beforeTheOtherTab = await read(...args);
      await patchAllStored(db.seasonTeams, setWins({ st_1: 9 }));
      return beforeTheOtherTab;
    });

    const written = await patchAllStored(
      db.seasonTeams,
      setWins({ st_1: 1, st_2: 1 }),
      ({ wins }) => wins === 0,
    );

    expect(written).toEqual(["st_2"]);
    expect(await winsByTeam()).toEqual({ st_1: 9, st_2: 1, st_3: 0 });
  });

  it("gives up on a document that keeps failing", async () => {
    const { storageInstance } = db.seasonTeams;
    const failWith = (status: number) =>
      vi.spyOn(storageInstance, "bulkWrite").mockImplementation(
        async (rows) =>
          ({
            error: rows.map(({ document }) => ({ status, documentId: document.id })),
          }) as unknown as Awaited<ReturnType<typeof storageInstance.bulkWrite>>,
      );

    const full = failWith(422);
    await expect(patchAllStored(db.seasonTeams, setWins({ st_1: 1 }))).rejects.toThrow(/st_1/);
    expect(full).toHaveBeenCalledTimes(1);
    vi.restoreAllMocks();

    const busy = failWith(409);
    await expect(patchAllStored(db.seasonTeams, setWins({ st_1: 1 }))).rejects.toThrow(/st_1/);
    expect(busy).toHaveBeenCalledTimes(5);
  });

  it("refuses a document that is gone, before writing any", async () => {
    await expect(patchAllStored(db.seasonTeams, setWins({ st_1: 1, st_gone: 1 }))).rejects.toThrow(
      "st_gone is gone",
    );
    expect(await winsByTeam()).toEqual({ st_1: 0, st_2: 0, st_3: 0 });
  });
});

describe("recording a result", () => {
  it("reads the whole season only once, also for the last game", async () => {
    await db.seasons.insert({
      id: SEASON_ID,
      name: "Lock",
      status: "active",
      createdAt: 1,
      preset: "mini",
      seasonLength: "sprint",
      masterSeed: "lock",
      leagues: [],
      currentGameDay: 0,
      rulesetVersion: 1,
    });
    const gameIds = ["sg_1", "sg_2", "sg_3"];
    await db.seasonGames.bulkInsert(
      gameIds.map((id, gameDay) => ({
        id,
        seasonId: SEASON_ID,
        gameDay,
        homeSeasonTeamId: "st_1",
        awaySeasonTeamId: "st_2",
        seriesId: "ser",
        status: "scheduled",
        boxscore: null,
        derivedSeed: id,
        completedAt: null,
        claimedBy: null,
      })),
    );
    const query = vi.spyOn(db.seasonGames.storageInstance, "query");

    for (const id of gameIds) {
      await applySeasonGameResult(db, id, makeGameSummary({ homeScore: 3, awayScore: 1 }));
    }

    const found = await Promise.all(query.mock.results.map(({ value }) => value));
    const wholeSeasonReads = found.filter(({ documents }) => documents.length === gameIds.length);
    expect(wholeSeasonReads).toHaveLength(gameIds.length);
    expect(await db.seasons.findOne(SEASON_ID).exec()).toMatchObject({
      status: "complete",
      championTeamId: "st_1",
    });
  });
});
