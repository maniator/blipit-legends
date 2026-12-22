/**
 * Integration tests for resetStaleInProgressGames.
 * Uses in-memory RxDB (fake-indexeddb) for isolation.
 */
import "fake-indexeddb/auto";

import { seasonGamesCollectionConfig } from "@feat/league/storage/seasonGamesSchema";
import { seasonPlayerStateCollectionConfig } from "@feat/league/storage/seasonPlayerStateSchema";
import { seasonsCollectionConfig } from "@feat/league/storage/seasonsSchema";
import { seasonTeamsCollectionConfig } from "@feat/league/storage/seasonTeamsSchema";
import { patchStored } from "@feat/league/utils/seasonLock";
import { createRxDatabase } from "rxdb";
import { getRxStorageMemory } from "rxdb/plugins/storage-memory";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { BallgameDb } from "@storage/db";

import { resetStaleInProgressGames } from "./resetStaleGames";

const makeName = () => `test_reset_${Math.random().toString(36).slice(2, 10)}`;

type TestDb = Awaited<ReturnType<typeof makeTestDb>>;

async function makeTestDb() {
  const db = await createRxDatabase({
    name: makeName(),
    storage: getRxStorageMemory(),
    multiInstance: false,
  });
  await db.addCollections({
    seasons: seasonsCollectionConfig,
    seasonTeams: seasonTeamsCollectionConfig,
    seasonGames: seasonGamesCollectionConfig,
    seasonPlayerState: seasonPlayerStateCollectionConfig,
  });
  return db;
}

const resetStale = (db: TestDb) => resetStaleInProgressGames(db as unknown as BallgameDb);

let db: TestDb;

beforeEach(async () => {
  db = await makeTestDb();
});
afterEach(async () => {
  await db.close();
});

const BASE_GAME = {
  seasonId: "s_season01",
  gameDay: 0,
  homeSeasonTeamId: "st_home",
  awaySeasonTeamId: "st_away",
  seriesId: "ser_1",
  derivedSeed: "abc123",
};

describe("resetStaleInProgressGames", () => {
  it("resets in_progress games to scheduled and nulls claimedBy", async () => {
    await db.seasonGames.insert({
      ...BASE_GAME,
      id: "sg_stale1",
      status: "in_progress",
      claimedBy: "dead-session-token",
      boxscore: null,
      completedAt: null,
    });

    const count = await resetStale(db);
    expect(count).toBe(1);

    const doc = await db.seasonGames.findOne("sg_stale1").exec();
    expect(doc?.status).toBe("scheduled");
    expect(doc?.claimedBy).toBeNull();
  });

  it("does not touch games that are already scheduled", async () => {
    await db.seasonGames.insert({
      ...BASE_GAME,
      id: "sg_sched1",
      status: "scheduled",
      claimedBy: null,
      boxscore: null,
      completedAt: null,
    });

    const count = await resetStale(db);
    expect(count).toBe(0);

    const doc = await db.seasonGames.findOne("sg_sched1").exec();
    expect(doc?.status).toBe("scheduled");
  });

  it("does not touch completed games", async () => {
    await db.seasonGames.insert({
      ...BASE_GAME,
      id: "sg_done1",
      status: "completed",
      claimedBy: null,
      boxscore: { homeScore: 3, awayScore: 2 },
      completedAt: Date.now(),
    });

    const count = await resetStale(db);
    expect(count).toBe(0);

    const doc = await db.seasonGames.findOne("sg_done1").exec();
    expect(doc?.status).toBe("completed");
  });

  it("returns the correct count when multiple stale games exist", async () => {
    await db.seasonGames.bulkInsert([
      {
        ...BASE_GAME,
        id: "sg_s1",
        status: "in_progress",
        claimedBy: "tok1",
        boxscore: null,
        completedAt: null,
      },
      {
        ...BASE_GAME,
        id: "sg_s2",
        status: "in_progress",
        claimedBy: "tok2",
        boxscore: null,
        completedAt: null,
      },
      {
        ...BASE_GAME,
        id: "sg_s3",
        status: "scheduled",
        claimedBy: null,
        boxscore: null,
        completedAt: null,
      },
    ]);

    const count = await resetStale(db);
    expect(count).toBe(2);
  });

  it("leaves a game alone that another tab finishes at that moment", async () => {
    const stale = { status: "in_progress", claimedBy: "tok", boxscore: null, completedAt: null };
    const game = await db.seasonGames.insert({ ...BASE_GAME, ...stale, id: "sg_race" });
    const storage = db.seasonGames.storageInstance;
    const write = storage.bulkWrite.bind(storage);
    vi.spyOn(storage, "bulkWrite").mockImplementationOnce(async (...args) => {
      await patchStored(game, { status: "completed", claimedBy: null });
      return write(...args);
    });

    await resetStale(db);

    expect((await db.seasonGames.findOne("sg_race").exec())?.status).toBe("completed");
  });
});
