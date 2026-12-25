import "fake-indexeddb/auto";

import { getRxStorageMemory } from "rxdb/plugins/storage-memory";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { BallgameDb } from "@storage/db";
import { createTestDb } from "@test/helpers/db";
import { makeState } from "@test/testHelpers";

import {
  clearSeasonGameProgress,
  dropClosedSeasonGames,
  isSeasonGameOpen,
  lastSeasonGameId,
  markOtherGameStarted,
  readSeasonGameProgress,
  type SeasonGameProgress,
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

const inInning = (seasonGameId: string, inning: number): SeasonGameProgress => ({
  ...progress,
  setup: { ...progress.setup, seasonGameId },
  stateSnapshot: { state: makeState({ inning }), rngState: 42 },
});
const inningKept = (id: string) => readSeasonGameProgress(id)?.stateSnapshot.state.inning;

describe("season game progress", () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.restoreAllMocks());

  it("reads back what was written, until it is cleared", () => {
    writeSeasonGameProgress(progress);
    expect(readSeasonGameProgress("sg_1")).toMatchObject({
      seed: "abc",
      setup: progress.setup,
      stateSnapshot: { state: { inning: 4 }, rngState: 42 },
    });
    clearSeasonGameProgress("sg_other");
    expect(readSeasonGameProgress("sg_1")).not.toBeNull();
    clearSeasonGameProgress("sg_1");
    expect(readSeasonGameProgress("sg_1")).toBeNull();
  });

  it("keeps every game that was left, each where it was", () => {
    writeSeasonGameProgress(inInning("sg_1", 4));
    writeSeasonGameProgress(inInning("sg_2", 7));
    expect([inningKept("sg_1"), inningKept("sg_2")]).toEqual([4, 7]);
    clearSeasonGameProgress("sg_2");
    expect([inningKept("sg_1"), inningKept("sg_2")]).toEqual([4, undefined]);
  });

  it("remembers which season game was last until another game starts, and keeps it", () => {
    expect(lastSeasonGameId()).toBeNull();
    writeSeasonGameProgress(progress);
    expect(lastSeasonGameId()).toBe("sg_1");
    markOtherGameStarted();
    expect(lastSeasonGameId()).toBeNull();
    expect(readSeasonGameProgress("sg_1")).not.toBeNull();
  });

  it("leaves the last game alone when a game can't be kept", () => {
    writeSeasonGameProgress(inInning("sg_1", 4));
    const full = vi.spyOn(localStorage, "setItem").mockImplementationOnce(() => {
      throw new Error("full");
    });
    expect(writeSeasonGameProgress(inInning("sg_2", 7))).toBe(false);
    full.mockRestore();
    expect(lastSeasonGameId()).toBe("sg_1");
  });

  it.each(["", "not json", "{}", '{"setup":{"seasonGameId":"sg_1"}}'])(
    "ignores unusable stored text %j",
    (stored) => {
      localStorage.setItem("seasonGameInProgress:sg_1", stored);
      expect(readSeasonGameProgress("sg_1")).toBeNull();
      localStorage.setItem("seasonGameInProgress", stored);
      expect(readSeasonGameProgress("sg_1")).toBeNull();
    },
  );

  describe("kept by an older version", () => {
    beforeEach(() => {
      localStorage.setItem("seasonGameInProgress", JSON.stringify(progress));
      localStorage.setItem("seasonGameWasLast", "true");
    });

    it("is still the last game and still kept", () => {
      expect(lastSeasonGameId()).toBe("sg_1");
      expect(inningKept("sg_1")).toBe(4);
    });

    it("survives another season game", () => {
      writeSeasonGameProgress(inInning("sg_2", 7));
      expect(lastSeasonGameId()).toBe("sg_2");
      expect([inningKept("sg_1"), inningKept("sg_2")]).toEqual([4, 7]);
    });

    it("moves again when an open tab of that version played on", () => {
      expect(inningKept("sg_1")).toBe(4);
      const at = (inning: number, pitchKey: number) =>
        JSON.stringify({
          ...progress,
          stateSnapshot: { state: makeState({ inning, pitchKey }), rngState: 42 },
        });
      localStorage.setItem("seasonGameInProgress", at(8, 200));
      expect(inningKept("sg_1")).toBe(8);
      localStorage.setItem("seasonGameInProgress", at(2, 20));
      expect(inningKept("sg_1")).toBe(8);
    });

    it("does not become the last game again when it wasn't", () => {
      localStorage.removeItem("seasonGameWasLast");
      expect(inningKept("sg_1")).toBe(4);
      expect(lastSeasonGameId()).toBeNull();
    });

    it("stays where it was when it can't be moved", () => {
      const full = vi.spyOn(localStorage, "setItem").mockImplementation(() => {
        full.mockRestore();
        throw new Error("full");
      });
      expect(readSeasonGameProgress("sg_1")).toBeNull();
      expect(inningKept("sg_1")).toBe(4);
    });
  });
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

  it("lets only games go on that are open", async () => {
    localStorage.clear();
    await db.seasonGames.insert({
      ...(await db.seasonGames.findOne("sg_1").exec())!.toMutableJSON(),
      id: "sg_2",
      status: "completed",
    });
    for (const id of ["sg_1", "sg_2", "sg_gone"]) writeSeasonGameProgress(inInning(id, 4));
    await dropClosedSeasonGames(() => Promise.resolve(db));
    expect(["sg_1", "sg_2", "sg_gone"].map(inningKept)).toEqual([4, undefined, undefined]);
  });

  it("is closed when the game is gone", async () => {
    await db.seasonGames.findOne("sg_1").remove();
    expect(await isOpen()).toBe(false);
  });
});
