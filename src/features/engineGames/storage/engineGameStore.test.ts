import "fake-indexeddb/auto";

import { advance, createGame, keepUp, type Running, startRunning } from "@blipit/engine";
import { testSetup } from "@blipit/engine/testing";
import { createRxDatabase, overwritable, type RxDatabase } from "rxdb";
import { getRxStorageDexie } from "rxdb/plugins/storage-dexie";
import { getRxStorageMemory } from "rxdb/plugins/storage-memory";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { BallgameDb } from "@storage/db";
import { createTestDb } from "@test/helpers/db";

import { type EngineGameStoreApi, type KeepResult, makeEngineGameStore } from "./engineGameStore";
import { createGameSaver } from "./gameSaver";
import { engineEventsCollectionConfig, engineGamesCollectionConfig } from "./schema";
import type { EngineGameRecord } from "./types";

const start = (seed = 1): Running => startRunning(createGame(testSetup(seed)));
const pitch = (running: Running): Running =>
  keepUp(running, advance(running.game, { until: "pitch" }));

/** Plays pitch by pitch, storing each one, until `done` or the end of the game. */
const playOn = async (
  store: EngineGameStoreApi,
  running: Running,
  done: (running: Running) => boolean = () => false,
): Promise<Running> => {
  let now = running;
  while (now.game.phase.at !== "final" && !done(now)) {
    now = pitch(now);
    await store.keep(now);
  }
  return now;
};

const reopen = async (store: EngineGameStoreApi, id: string): Promise<Running> => {
  const opened = await store.open(id);
  if (!opened.ok) throw new Error(opened.why);
  return opened.running;
};

const KEPT = { stored: true, unstored: [] } as const satisfies KeepResult;
const refused = (why: string) => ({ stored: false, why });

let db: BallgameDb;
let store: EngineGameStoreApi;

beforeEach(async () => {
  db = await createTestDb(getRxStorageMemory());
  store = makeEngineGameStore(async () => db);
});

afterEach(async () => {
  vi.restoreAllMocks();
  await db.close();
});

const change = async (id: string, patch: Partial<EngineGameRecord>) => {
  await (await db.engineGames.findOne(id).exec())!.patch(patch);
};

describe("a game on the new engine", () => {
  it("ends the same when it is closed and reopened again and again", async () => {
    const neverLeft = await playOn({ ...store, keep: async () => KEPT }, start());

    await store.create({ running: start() });
    let running = await reopen(store, "test-1");
    let pitches = 0;
    while (running.game.phase.at !== "final") {
      running = pitch(running);
      await store.keep(running);
      if (++pitches % 25 === 0 && running.game.phase.at !== "final")
        running = await reopen(store, "test-1");
    }

    const record = (await store.read("test-1"))!;
    expect(record).toMatchObject({ status: "final", body: { game: { snapshot: null } } });
    expect(record.body.game.book).toEqual(neverLeft.book);
    expect(await store.open("test-1")).toEqual({ ok: false, why: "finished" });
  }, 30_000);

  it("keeps the season game and what the app adds", async () => {
    const app = { name: "Visitors vs Hosts", seed: "abc" };
    await store.create({ running: start(), seasonGameId: "test-1", app });
    await store.keep(pitch(start()));
    expect(await store.open("test-1")).toMatchObject({ ok: true, seasonGameId: "test-1", app });
  });

  it("can't be begun again", async () => {
    await store.create({ running: start() });
    const later = await playOn(store, start(), ({ book }) => book.next > 50);

    expect(await store.create({ running: start() })).toBe(false);
    expect((await reopen(store, "test-1")).book).toEqual(later.book);
  });

  it("isn't written over by an older state, nor once it is over", async () => {
    await store.create({ running: start() });
    const early = pitch(start());
    const late = await playOn(store, early, ({ book }) => book.next > 50);
    expect(await store.keep(early)).toEqual(refused("newer"));
    expect((await reopen(store, "test-1")).book).toEqual(late.book);

    await playOn(store, late);
    expect(await store.keep(late)).toEqual(refused("over"));
    expect((await store.read("test-1"))?.status).toBe("final");
  }, 30_000);

  it("isn't brought back by a save that comes after it was deleted", async () => {
    await store.create({ running: start() });
    const running = await playOn(store, start(), ({ book }) => book.innings >= 2);
    expect(await db.engineEvents.find().exec()).not.toEqual([]);

    await store.remove("test-1");
    expect(await store.keep(pitch(running))).toEqual(refused("missing"));

    expect(await store.open("test-1")).toEqual({ ok: false, why: "missing" });
    expect(await db.engineGames.find().exec()).toEqual([]);
    expect(await db.engineEvents.find().exec()).toEqual([]);
    // The same game can begin again after that.
    expect(await store.create({ running: start() })).toBe(true);
    expect(await store.open("test-1")).toMatchObject({ ok: true });
  });

  it("from a newer app, or a damaged one, is left as it is", async () => {
    await store.create({ running: start() });
    const { body } = (await store.read("test-1"))!;
    const newer = { format: 99, body: { ...body, game: { ...body.game, format: 99 } } };
    await change("test-1", newer);
    expect(await store.open("test-1")).toEqual({ ok: false, why: "newer" });
    expect(await store.keep(pitch(start()))).toEqual(refused("newer"));
    expect(await store.read("test-1")).toMatchObject(newer);

    const damaged = { format: 1, body: { ...body, game: { ...body.game, setup: {} } } };
    await change("test-1", damaged as unknown as Partial<EngineGameRecord>);
    expect(await store.open("test-1")).toEqual({ ok: false, why: "damaged" });
    expect((await store.read("test-1"))?.body.game.setup).toEqual({});
  });

  it("can be deleted when it can't be opened", async () => {
    await store.create({ running: start() });
    await playOn(store, start(), ({ book }) => book.innings >= 2);
    await change("test-1", { body: { game: {}, app: {} } } as unknown as Partial<EngineGameRecord>);
    await store.remove("test-1");
    expect(await store.open("test-1")).toEqual({ ok: false, why: "missing" });
    expect(await db.engineEvents.find().exec()).toEqual([]);
  });

  it("that is over in a newer app isn't settled here", async () => {
    await store.create({ running: start() });
    await change("test-1", { format: 99, status: "final" });
    await store.settle("test-1");
    expect((await store.read("test-1"))?.status).toBe("final");
  });

  it("leaves no events when it is deleted in the middle of a save", async () => {
    await store.create({ running: start() });
    const states: Running[] = [start()];
    while (states.at(-1)!.closed.length === 0) states.push(pitch(states.at(-1)!));
    const { engineEvents } = db;
    const write = engineEvents.storageInstance.bulkWrite.bind(engineEvents.storageInstance);
    vi.spyOn(engineEvents.storageInstance, "bulkWrite").mockImplementationOnce(async (...args) => {
      await store.remove("test-1");
      return write(...args);
    });

    expect(await store.keep(states.at(-1)!)).toEqual(refused("missing"));
    expect(await db.engineEvents.find().exec()).toEqual([]);
  });

  it("leaves no events when it is saved in the middle of being deleted", async () => {
    await store.create({ running: start() });
    let running = start();
    while (running.closed.length === 0) running = pitch(running);
    const { storageInstance } = db.engineGames;
    const write = storageInstance.bulkWrite.bind(storageInstance);
    vi.spyOn(storageInstance, "bulkWrite").mockImplementationOnce(async (...args) => {
      await store.keep(running);
      return write(...args);
    });

    await store.remove("test-1");
    expect(await store.open("test-1")).toEqual({ ok: false, why: "missing" });
    expect(await db.engineEvents.find().exec()).toEqual([]);
  });
});

describe("the events of a game", () => {
  it("are kept by half inning, and go once the game is settled", async () => {
    await store.create({ running: start() });
    const { book } = await playOn(store, start());
    const record = (await store.read("test-1"))!;
    const halves = await store.readHalves("test-1");
    expect(halves.slice(0, 3).map(({ id }) => id)).toEqual([
      "test-1:1:0",
      "test-1:1:1",
      "test-1:2:0",
    ]);
    const numbers = halves.flatMap(({ events }) => events.map(({ n }) => n));
    expect(numbers).toEqual(Array.from({ length: book.next }, (_, n) => n));

    await store.settle("test-1");
    expect(await store.read("test-1")).toMatchObject({ status: "settled", body: record.body });
    expect(await store.readHalves("test-1")).toEqual([]);
    // Deleted rows stay on the disk, so they must be small.
    const ids = halves.map(({ id }) => id);
    const rows = await db.engineEvents.storageInstance.findDocumentsById(ids, true);
    expect(rows).toHaveLength(ids.length);
    expect(rows.every(({ _deleted, events }) => _deleted && events.length === 0)).toBe(true);
    await store.remove("test-1");
    const [row] = await db.engineGames.storageInstance.findDocumentsById(["test-1"], true);
    expect(row).toMatchObject({ _deleted: true, body: {} });
    expect(row.body).toEqual({});
  }, 30_000);

  it("go the next time when settling was cut short", async () => {
    await store.create({ running: start() });
    await playOn(store, start());
    const { storageInstance } = db.engineEvents;
    vi.spyOn(storageInstance, "bulkWrite").mockRejectedValueOnce(new Error("closed"));
    await expect(store.settle("test-1")).rejects.toThrow("closed");
    expect(await store.readHalves("test-1")).not.toEqual([]);

    await store.settle("test-1");
    expect(await store.readHalves("test-1")).toEqual([]);
  }, 30_000);

  it("stay when they don't match the box score", async () => {
    const log = vi.spyOn(console, "warn").mockImplementation(() => {});
    await store.create({ running: start() });
    await playOn(store, start());
    const record = (await store.read("test-1"))!;
    await db.engineEvents.findOne("test-1:4:1").remove();

    await store.settle("test-1");
    expect((await store.read("test-1"))?.status).toBe("settled");
    await store.settle("test-1");
    expect(await store.readHalves("test-1")).not.toEqual([]);
    expect(log).toHaveBeenCalled();
  }, 30_000);

  it("stay while the game is on", async () => {
    await store.create({ running: start() });
    await playOn(store, start(), ({ book }) => book.innings >= 2);
    await store.settle("test-1");
    expect((await store.read("test-1"))?.status).toBe("live");
    expect(await db.engineEvents.find().exec()).not.toEqual([]);
  });

  it("are stored before the game goes on without them", async () => {
    await store.create({ running: start() });
    let running = start();
    while (running.closed.length === 0) running = pitch(running);
    vi.spyOn(db.engineGames.storageInstance, "bulkWrite").mockRejectedValueOnce(
      new Error("closed"),
    );
    await expect(store.keep(running)).rejects.toThrow("closed");
    expect(await db.engineEvents.find().exec()).toHaveLength(1);
    // The saved game hasn't got that far, so its history doesn't give away what comes next.
    expect(await store.readHalves("test-1")).toEqual([]);
  });

  it("come back to be tried again when they can't be stored, also those of the last one", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    await store.create({ running: start() });
    const end = await playOn({ ...store, keep: async () => KEPT }, start());
    expect(end.closed).toHaveLength(1);
    const { storageInstance } = db.engineEvents;
    vi.spyOn(storageInstance, "bulkWrite").mockRejectedValueOnce(new Error("full"));
    expect(await store.keep(end)).toEqual({ stored: true, unstored: end.closed });
    expect((await store.read("test-1"))?.status).toBe("final");

    expect(await store.keep(end)).toEqual(KEPT);
    expect(await store.readHalves("test-1")).toHaveLength(1);
  }, 30_000);

  it("that can't be stored don't keep the game from being stored", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(db.engineEvents.storageInstance, "bulkWrite").mockRejectedValue(new Error("full"));
    await store.create({ running: start() });
    const running = await playOn(store, start(), ({ book }) => book.innings >= 2);
    expect((await reopen(store, "test-1")).book).toEqual(running.book);
  });
});

describe("the end of a game whose last events are refused once", () => {
  it("still settles with all of them", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const onProblem = vi.fn();
    const saver = createGameSaver({ store, begin: {}, onProblem });
    let running = start();
    saver.keep(running);
    while (running.game.phase.at !== "final") {
      running = keepUp(running, advance(running.game, { until: "half" }));
      if (running.game.phase.at === "final") {
        const { storageInstance } = db.engineEvents;
        vi.spyOn(storageInstance, "bulkWrite").mockRejectedValueOnce(new Error("busy"));
      }
      saver.keep(running);
      await saver.flush();
    }

    expect(await saver.stop()).toBe(true);
    await store.settle("test-1");
    expect((await store.read("test-1"))?.body.eventsKept).toBeUndefined();
    expect(await db.engineEvents.find().exec()).toEqual([]);
    expect(onProblem).not.toHaveBeenCalled();
  }, 30_000);
});

describe("a device that is full", () => {
  it("keeps the last good save", async () => {
    await store.create({ running: start() });
    const good = await playOn(store, start(), ({ book }) => book.next > 50);
    const write = vi.spyOn(db.engineGames.storageInstance, "bulkWrite");
    write.mockRejectedValueOnce(new Error("full"));

    const next = pitch(good);
    await expect(store.keep(next)).rejects.toThrow("full");
    expect((await reopen(store, "test-1")).book).toEqual(good.book);

    expect(await store.keep(next)).toEqual(KEPT);
    expect((await reopen(store, "test-1")).book).toEqual(next.book);
  });
});

describe("a second tab", () => {
  /** Another database on the same IndexedDB: neither hears of the other's writes. */
  const openTab = async (): Promise<RxDatabase> => {
    const { isDevMode } = overwritable;
    // RxDB only allows a second instance in one page in dev mode.
    overwritable.isDevMode = () => true;
    try {
      const tab = await createRxDatabase({
        name: "engine-tabs",
        storage: getRxStorageDexie(),
        multiInstance: false,
        ignoreDuplicate: true,
      });
      await tab.addCollections({
        engineGames: engineGamesCollectionConfig,
        engineEvents: engineEventsCollectionConfig,
      });
      return tab;
    } finally {
      overwritable.isDevMode = isDevMode;
    }
  };

  it("opens the game where the first one left it, and plays on", async () => {
    // RxDB allows few collections at a time.
    await db.close();
    const tabs = [await openTab(), await openTab()];
    const [first, second] = tabs.map((tab) =>
      makeEngineGameStore(async () => tab as unknown as BallgameDb),
    );
    try {
      await first.create({ running: start() });
      expect(await second.create({ running: start() })).toBe(false);
      await second.open("test-1");
      const left = await playOn(first, start(), ({ book }) => book.innings >= 2);

      const resumed = await reopen(second, "test-1");
      expect(resumed.book).toEqual(left.book);
      const next = pitch(resumed);
      expect(await second.keep(next)).toEqual(KEPT);
      expect((await reopen(first, "test-1")).book).toEqual(next.book);

      // Writes at the same moment both arrive.
      const [games] = tabs.map((tab) => tab.engineGames as BallgameDb["engineGames"]);
      const { storageInstance } = games;
      const write = storageInstance.bulkWrite.bind(storageInstance);
      const later = pitch(next);
      vi.spyOn(storageInstance, "bulkWrite").mockImplementationOnce(async (...args) => {
        await second.keep(next);
        return write(...args);
      });
      expect(await first.keep(later)).toEqual(KEPT);
      expect((await reopen(second, "test-1")).book).toEqual(later.book);
    } finally {
      await Promise.all(tabs.map((tab) => tab.close()));
    }
  }, 30_000);
});
