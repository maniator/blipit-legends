import "fake-indexeddb/auto";

import { newEngine } from "@feat/gameplay/engineAdapter";
import { getRxStorageMemory } from "rxdb/plugins/storage-memory";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { BallgameDb } from "@storage/db";
import { readStoredDocs, writeStoredDoc } from "@storage/storedDocs";
import type { GameSaveSetup } from "@storage/types";
import { createTestDb } from "@test/helpers/db";
import { startNewEngineGame } from "@test/helpers/newEngine";

import { countFinishedGames } from "./countFinishedGames";

const disk = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@storage/db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@storage/db")>()),
  getDb: async () => disk.db,
}));

let db: BallgameDb;
const setup: GameSaveSetup = {
  strategy: "balanced",
  managedTeam: null,
  managerMode: false,
  awayTeam: "away",
  homeTeam: "home",
};

/** A game as its page stores it. The app closed before the page could count it. */
const keepGame = async (
  id: string,
  { pitches = Infinity, isFromBefore = true, countsAs = undefined as string | undefined } = {},
) => {
  const game = startNewEngineGame(1, { gameInstanceId: id });
  const labels = { name: id, seed: "a1", createdAt: 5, setup };
  const keeper = newEngine.begin(game.session(), labels, () => {})!;
  if (pitches === Infinity) game.playOut();
  else for (let i = 0; i < pitches; i++) game.pitch();
  keeper.keep(game.session(), labels);
  await keeper.stop();
  await writeStoredDoc(db.engineGames, id, (now) => {
    if (!now) return null;
    const view = { ...now.body.app.view!, ...(countsAs && { countsAs }) };
    const body = { ...now.body, app: { ...now.body.app, view } };
    return { ...now, body, updated: isFromBefore ? 1_000 : now.updated };
  });
  return game.view();
};

const statusOf = async (id: string) => (await readStoredDocs(db.engineGames, [id]))[0].status;

beforeEach(async () => {
  db = await createTestDb(getRxStorageMemory());
  disk.db = db;
});

afterEach(async () => {
  await db.close();
});

describe("games outside a league that were over when the app closed", () => {
  it("get into the career stats once, with the day they were played", async () => {
    const { score } = await keepGame("g_1");
    expect(await statusOf("g_1")).toBe("final");

    await countFinishedGames(db);
    const batters = await db.batterGameStats.count().exec();
    await countFinishedGames(db);

    const [counted, ...others] = await db.completedGames.find().exec();
    expect(others).toEqual([]);
    expect(counted.toJSON()).toMatchObject({
      id: "g_1",
      playedAt: 1_000,
      awayScore: score[0],
      homeScore: score[1],
      schemaVersion: 2,
    });
    expect(batters).toBeGreaterThan(17);
    expect(await db.batterGameStats.count().exec()).toBe(batters);
    expect(await statusOf("g_1")).toBe("settled");
  }, 30_000);

  it("count as the game they go on from, and only the first of them", async () => {
    await keepGame("g_1", { countsAs: "old" });
    await keepGame("g_2", { countsAs: "old" });
    await countFinishedGames(db);
    const counted = await db.completedGames.find().exec();
    expect(counted.map(({ id }) => id)).toEqual(["old"]);
    expect([await statusOf("g_1"), await statusOf("g_2")]).toEqual(["settled", "settled"]);
  }, 30_000);

  it("are left alone while they go on, or while their own page counts them", async () => {
    await keepGame("g_live", { pitches: 20 });
    await keepGame("g_now", { isFromBefore: false });
    await countFinishedGames(db);
    expect(await db.completedGames.find().exec()).toEqual([]);
    expect(await statusOf("g_live")).toBe("live");
    expect(await statusOf("g_now")).toBe("final");
  }, 30_000);

  it("are tried again next time when one can't be counted, and don't hold up the others", async () => {
    await keepGame("g_1");
    await keepGame("g_2");
    vi.spyOn(db.completedGames, "insert").mockRejectedValueOnce(new Error("disk full"));
    await countFinishedGames(db);
    expect([await statusOf("g_1"), await statusOf("g_2")].sort()).toEqual(["final", "settled"]);
    await countFinishedGames(db);
    expect(await db.completedGames.count().exec()).toBe(2);
  }, 30_000);
});
