import "fake-indexeddb/auto";

import { advance, createGame, keepUp, type Running, startRunning } from "@blipit/engine";
import { testSetup } from "@blipit/engine/testing";
import { createRxDatabase, overwritable, type RxDatabase } from "rxdb";
import { getRxStorageDexie } from "rxdb/plugins/storage-dexie";
import { getRxStorageMemory } from "rxdb/plugins/storage-memory";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { BallgameDb } from "@storage/db";
import { createTestDb } from "@test/helpers/db";

import { type EngineGameStoreApi, makeEngineGameStore } from "./engineGameStore";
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
    const neverLeft = await playOn({ ...store, keep: async () => true }, start());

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
    const app = { positions: { "home-SS": "SS" } };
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
    expect(await store.keep(early)).toBe(false);
    expect((await reopen(store, "test-1")).book).toEqual(late.book);

    await playOn(store, late);
    expect(await store.keep(late)).toBe(false);
    expect((await store.read("test-1"))?.status).toBe("final");
  }, 30_000);

  it("isn't brought back by a save that comes after it was deleted", async () => {
    await store.create({ running: start() });
    const running = await playOn(store, start(), ({ book }) => book.innings >= 2);
    expect(await db.engineEvents.find().exec()).not.toEqual([]);

    await store.remove("test-1");
    expect(await store.keep(pitch(running))).toBe(false);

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
    expect(await store.keep(pitch(start()))).toBe(false);
    expect(await store.read("test-1")).toMatchObject(newer);

    const damaged = { format: 1, body: { ...body, game: { ...body.game, setup: {} } } };
    await change("test-1", damaged as unknown as Partial<EngineGameRecord>);
    expect(await store.open("test-1")).toEqual({ ok: false, why: "damaged" });
    expect((await store.read("test-1"))?.body.game.setup).toEqual({});
  });
});

describe("the events of a game", () => {
  it("are kept by half inning, and go once the game is settled", async () => {
    await store.create({ running: start() });
    const { book } = await playOn(store, start());
    const record = (await store.read("test-1"))!;
    const halves = await store.readHalves(record);
    expect(halves.slice(0, 3).map(({ id }) => id)).toEqual([
      "test-1:1:0",
      "test-1:1:1",
      "test-1:2:0",
    ]);
    const numbers = halves.flatMap(({ events }) => events.map(({ n }) => n));
    expect(numbers).toEqual(Array.from({ length: book.next }, (_, n) => n));

    await store.settle("test-1");
    expect(await store.read("test-1")).toMatchObject({ status: "settled", body: record.body });
    expect(await store.readHalves(record)).toEqual([]);
  }, 30_000);

  it("stay when they don't match the box score", async () => {
    const log = vi.spyOn(console, "warn").mockImplementation(() => {});
    await store.create({ running: start() });
    await playOn(store, start());
    const record = (await store.read("test-1"))!;
    await db.engineEvents.findOne("test-1:4:1").remove();

    await store.settle("test-1");
    expect((await store.read("test-1"))?.status).toBe("settled");
    expect(await store.readHalves(record)).not.toEqual([]);
    expect(log).toHaveBeenCalled();
  }, 30_000);

  it("stay while the game is on", async () => {
    await store.create({ running: start() });
    await playOn(store, start(), ({ book }) => book.innings >= 2);
    await store.settle("test-1");
    expect((await store.read("test-1"))?.status).toBe("live");
    expect(await db.engineEvents.find().exec()).not.toEqual([]);
  });

  it("that can't be stored don't keep the game from being stored", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(db.engineEvents.storageInstance, "bulkWrite").mockRejectedValue(new Error("full"));
    await store.create({ running: start() });
    const running = await playOn(store, start(), ({ book }) => book.innings >= 2);
    expect((await reopen(store, "test-1")).book).toEqual(running.book);
  });
});

describe("a device that is full", () => {
  it("keeps the last good save, whichever write it refuses", async () => {
    await store.create({ running: start() });
    const good = await playOn(store, start(), ({ book }) => book.next > 50);
    const write = vi.spyOn(db.engineGames.storageInstance, "bulkWrite");
    write.mockRejectedValueOnce(new Error("full"));

    const next = pitch(good);
    await expect(store.keep(next)).rejects.toThrow("full");
    expect((await reopen(store, "test-1")).book).toEqual(good.book);

    expect(await store.keep(next)).toBe(true);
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
      await second.open("test-1");
      const left = await playOn(first, start(), ({ book }) => book.innings >= 2);

      const resumed = await reopen(second, "test-1");
      expect(resumed.book).toEqual(left.book);
      const next = pitch(resumed);
      expect(await second.keep(next)).toBe(true);
      expect((await reopen(first, "test-1")).book).toEqual(next.book);
    } finally {
      await Promise.all(tabs.map((tab) => tab.close()));
    }
  }, 30_000);
});
