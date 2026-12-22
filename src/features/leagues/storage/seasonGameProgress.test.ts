import "fake-indexeddb/auto";

import { getRxStorageMemory } from "rxdb/plugins/storage-memory";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import type { BallgameDb } from "@storage/db";
import { createTestDb } from "@test/helpers/db";
import { makeState } from "@test/testHelpers";

import {
  clearSeasonGameProgress,
  isSeasonGameOpen,
  markOtherGameStarted,
  readSeasonGameProgress,
  type SeasonGameProgress,
  wasSeasonGameLast,
  writeSeasonGameProgress,
} from "./seasonGameProgress";

const progress: SeasonGameProgress = {
  seed: "abc",
  setup: {
    strategy: "contact",
    managedTeam: 1,
    managerMode: true,
    homeTeam: "ct_h",
    awayTeam: "ct_a",
    seasonGameId: "sg_1",
  },
  stateSnapshot: { state: makeState({ inning: 4 }), rngState: 42 },
};

describe("season game progress", () => {
  beforeEach(() => localStorage.clear());

  it("reads back what was written, until it is cleared", () => {
    writeSeasonGameProgress(progress);
    expect(readSeasonGameProgress()).toMatchObject({
      seed: "abc",
      setup: progress.setup,
      stateSnapshot: { state: { inning: 4 }, rngState: 42 },
    });
    clearSeasonGameProgress("sg_other");
    expect(readSeasonGameProgress()).not.toBeNull();
    clearSeasonGameProgress("sg_1");
    expect(readSeasonGameProgress()).toBeNull();
  });

  it("remembers that a season game was last until another game starts, and keeps it", () => {
    expect(wasSeasonGameLast()).toBe(false);
    writeSeasonGameProgress(progress);
    expect(wasSeasonGameLast()).toBe(true);
    markOtherGameStarted();
    expect(wasSeasonGameLast()).toBe(false);
    expect(readSeasonGameProgress()).not.toBeNull();
  });

  it.each(["", "not json", "{}", '{"setup":{"seasonGameId":"sg_1"}}'])(
    "ignores unusable stored text %j",
    (stored) => {
      localStorage.setItem("seasonGameInProgress", stored);
      expect(readSeasonGameProgress()).toBeNull();
    },
  );
});

describe("isSeasonGameOpen", () => {
  let db: BallgameDb;
  const isOpen = () => isSeasonGameOpen("sg_1", () => Promise.resolve(db));

  beforeEach(async () => {
    db = await createTestDb(getRxStorageMemory());
    await db.seasons.insert({
      id: "s_1",
      name: "S",
      status: "active",
      createdAt: 1,
      preset: "mini",
      seasonLength: "sprint",
      masterSeed: "m",
      leagues: [],
      currentGameDay: 0,
      rulesetVersion: 1,
    });
    await db.seasonGames.insert({
      id: "sg_1",
      seasonId: "s_1",
      gameDay: 0,
      homeSeasonTeamId: "h",
      awaySeasonTeamId: "a",
      seriesId: "ser",
      status: "scheduled",
      boxscore: null,
      derivedSeed: "d",
      completedAt: null,
      claimedBy: null,
    });
  });

  afterEach(() => db.close());

  it("is open while the game has no result and its season is active", async () => {
    expect(await isOpen()).toBe(true);
  });

  it("is closed once the game has a result", async () => {
    await db.seasonGames.findOne("sg_1").patch({ status: "completed" });
    expect(await isOpen()).toBe(false);
  });

  it("is closed once the season is abandoned", async () => {
    await db.seasons.findOne("s_1").patch({ status: "abandoned" });
    expect(await isOpen()).toBe(false);
  });

  it("is closed when the game is gone", async () => {
    await db.seasonGames.findOne("sg_1").remove();
    expect(await isOpen()).toBe(false);
  });
});
