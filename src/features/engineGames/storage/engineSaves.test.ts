import "fake-indexeddb/auto";

import { SAVE_FORMAT } from "@blipit/engine";
import type { NewGame } from "@feat/gameplay/context/newEngine";
import type { Session } from "@feat/gameplay/engineAdapter/sessionType";
import { makeSaveStore } from "@feat/saves/storage/saveStore";
import { getRxStorageMemory } from "rxdb/plugins/storage-memory";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { BallgameDb } from "@storage/db";
import { fnv1a } from "@storage/hash";
import { createTestDb } from "@test/helpers/db";
import { startNewEngineGame } from "@test/helpers/newEngine";

import { makeEngineGameStore } from "./engineGameStore";
import { KNOWN_SAVE_FORMAT } from "./engineSaves";
import type { EngineGameApp } from "./types";

let db: BallgameDb;
let store: ReturnType<typeof makeSaveStore>;
let games: ReturnType<typeof makeEngineGameStore>;

beforeEach(async () => {
  db = await createTestDb(getRxStorageMemory());
  store = makeSaveStore(async () => db);
  games = makeEngineGameStore(async () => db);
});

afterEach(async () => {
  vi.useRealTimers();
  await db.close();
});

const appFor = ({ view }: NewGame, name: string): EngineGameApp => ({
  name,
  seed: "a1",
  createdAt: 1,
  setup: {
    strategy: "balanced",
    managedTeam: null,
    managerMode: false,
    homeTeam: "home",
    awayTeam: "away",
  },
  view,
});

/** Stores a game on the engine, half an inning or more into it. */
const storeNew = async (id: string, seasonGameId?: string) => {
  const game = startNewEngineGame(1, { gameInstanceId: id });
  const begun = game.session();
  await store.storeEngineGame(id, () =>
    games.create({ running: begun.running, app: appFor(begun, id), seasonGameId }),
  );
  while (game.session().closed.length < 1) game.pitch();
  const now: Session = game.session();
  await games.keep({ ...now.running, closed: [...now.closed] }, appFor(now, id));
  return now;
};

const storeClassic = (id: string) =>
  store.createSave(
    { homeTeamId: "h", awayTeamId: "a", seed: "1", setup: appFor({} as NewGame, id).setup },
    { id },
  );
const ids = async () => (await store.listSaves()).map(({ id }) => id);

describe("saves of games on the engine", () => {
  it("are listed with those of a previous version, last played first, without league games", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: 1_000 });
    await storeNew("game_1");
    vi.setSystemTime(2_000);
    await storeClassic("save_1");
    vi.setSystemTime(3_000);
    await storeNew("sg_1", "sg_1");
    await storeNew("game_2");
    expect(await ids()).toEqual(["game_2", "save_1", "game_1"]);
  });

  it("share the limit of three with those of a previous version", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: 1_000 });
    await storeNew("game_1");
    for (const [i, id] of ["save_1", "save_2"].entries()) {
      vi.setSystemTime(2_000 + i);
      await storeClassic(id);
    }
    vi.setSystemTime(3_000);
    await storeClassic("save_3");
    expect(await ids()).toEqual(["save_3", "save_2", "save_1"]);
    expect(await db.engineEvents.find().exec()).toEqual([]);
    vi.setSystemTime(4_000);
    await storeNew("game_2");
    expect(await ids()).toEqual(["game_2", "save_3", "save_2"]);
  });

  it("go through a file and back, history included, without needing the teams", async () => {
    const { running } = await storeNew("game_1");
    const halves = await games.readHalves("game_1");
    expect(halves).not.toEqual([]);
    const file = await store.exportRxdbSave("game_1");
    expect(JSON.parse(file).appVersion).toMatch(/^\d+\.\d+\.\d+$/);
    await store.deleteSave("game_1");
    expect(await ids()).toEqual([]);

    expect(await store.importRxdbSave(file)).toMatchObject({ id: "game_1", onNewEngine: true });
    const opened = await games.open("game_1");
    expect(opened.ok && opened.running.book).toEqual(running.book);
    expect(await games.readHalves("game_1")).toMatchObject(halves.map(({ id }) => ({ id })));
  });

  it("changes nothing when the file is damaged", async () => {
    await storeNew("game_1");
    const file = await store.exportRxdbSave("game_1");
    await store.deleteSave("game_1");
    await expect(store.importRxdbSave(file.replace('"inning": 1', '"inning": 2'))).rejects.toThrow(
      /signature/,
    );
    expect(await ids()).toEqual([]);
  });

  it("stay as they are when a file can't be stored, or comes from a newer app", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: 1_000 });
    await storeNew("game_1");
    const file = await store.exportRxdbSave("game_1");
    const before = await games.read("game_1");
    const write = vi
      .spyOn(db.engineGames.storageInstance, "bulkWrite")
      .mockRejectedValue(new Error("full"));
    await expect(store.importRxdbSave(file)).rejects.toThrow("full");
    write.mockRestore();

    const { version, header, events } = JSON.parse(file);
    header.format = SAVE_FORMAT + 1;
    const sig = fnv1a("ballgame:engine-game:v3" + JSON.stringify({ header, events }));
    const newer = JSON.stringify({ version, header, events, sig });
    await expect(store.importRxdbSave(newer)).rejects.toThrow(/newer version/);
    expect(await games.read("game_1")).toEqual(before);
    expect(KNOWN_SAVE_FORMAT).toBe(SAVE_FORMAT);
  });

  it("aren't deleted to make room for a file, nor for a game that can't be stored", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: 1_000 });
    await storeNew("game_0");
    const file = await store.exportRxdbSave("game_0");
    await store.deleteSave("game_0");
    for (const [i, id] of ["game_1", "game_2", "game_3"].entries()) {
      vi.setSystemTime(2_000 + i);
      await storeNew(id);
    }
    const refused = store.storeEngineGame("game_4", async () => {
      throw new Error("full");
    });
    await expect(refused).rejects.toThrow("full");
    expect(await ids()).toEqual(["game_3", "game_2", "game_1"]);
    vi.setSystemTime(3_000);
    await store.importRxdbSave(file);
    expect(await ids()).toEqual(["game_0", "game_3", "game_2", "game_1"]);
  });

  it("stay stored when the oldest save can't be deleted to make room", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: 1_000 });
    vi.spyOn(console, "warn").mockImplementation(() => {});
    for (const id of ["save_1", "save_2", "save_3"]) await storeClassic(id);
    const write = db.saves.storageInstance.bulkWrite;
    db.saves.storageInstance.bulkWrite = async () => {
      throw new Error("full");
    };
    vi.setSystemTime(2_000);
    await expect(storeNew("game_1")).resolves.toBeDefined();
    db.saves.storageInstance.bulkWrite = write;
    expect((await ids())[0]).toBe("game_1");
    expect((await games.read("game_1"))?.body.app.view?.pitchKey).toBeGreaterThan(0);
  });
});
