import { createRxDatabase, type RxStorage } from "rxdb";
import { getRxStorageMemory } from "rxdb/plugins/storage-memory";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  dismissUnsaved,
  expectNoDatabase,
  getUnsaved,
  isDeviceFull,
  isOutOfSpace,
  keepInCache,
  NoSpaceError,
  onOutOfSpace,
  removeCache,
  subscribeToUnsaved,
  watchOpening,
  watchWrites,
} from "./deviceSpace";

const full = () => new DOMException("Encountered full disk while opening", "QuotaExceededError");

afterEach(() => {
  dismissUnsaved();
  expectNoDatabase();
  vi.unstubAllGlobals();
});

describe("isOutOfSpace", () => {
  // As Chrome 159 worded them on a small disk that was filled on purpose, except Safari's.
  it.each([
    ["QuotaExceededError", "Encountered full disk while opening backing store for indexedDB.open."],
    [
      "UnknownError",
      "Connection is closing because of: IO error: 000003.log: FILE_ERROR_NO_SPACE (ChromeMethodBFE: 3::WritableFileAppend::8)",
    ],
    ["DataError", "Failed to write blobs (IOError)"],
    ["UnknownError", "database or disk is full"],
  ])("knows %s: %s", (name, message) => {
    expect(isOutOfSpace(new DOMException(message, name))).toBe(true);
  });

  it("finds it inside the errors of libraries", () => {
    const dexie = Object.assign(new Error("Transaction aborted"), { inner: full() });
    expect(isOutOfSpace(new Error("The upgrade stopped", { cause: dexie }))).toBe(true);
  });

  it.each([undefined, null, "quota", new Error("CONFLICT"), new TypeError("Failed to fetch")])(
    "leaves other problems alone: %s",
    (error) => expect(isOutOfSpace(error)).toBe(false),
  );

  it("ends on an error that holds itself", () => {
    const error = new Error("round");
    error.cause = error;
    expect(isOutOfSpace(error)).toBe(false);
  });
});

describe("writes", () => {
  const schema = {
    version: 0,
    primaryKey: "id",
    type: "object",
    properties: { id: { type: "string", maxLength: 20 } },
    required: ["id"],
  } as const;

  /** A database whose writes fail with `problem.error` while it is set. */
  const openDb = async () => {
    const problem: { error: unknown } = { error: null };
    const memory = getRxStorageMemory();
    const failing: RxStorage<unknown, unknown> = {
      name: memory.name,
      rxdbVersion: memory.rxdbVersion,
      createStorageInstance: async (params) => {
        const instance = await memory.createStorageInstance(params as never);
        const write = instance.bulkWrite.bind(instance);
        instance.bulkWrite = async (...args) => {
          if (problem.error) throw problem.error;
          return write(...args);
        };
        return instance as never;
      },
    };
    const db = await createRxDatabase({
      name: `space-${Math.random().toString(36).slice(2)}`,
      storage: watchWrites(failing) as never,
      multiInstance: false,
    });
    await db.addCollections({ saves: { schema }, teams: { schema } });
    return { db, problem };
  };

  it("tells what didn't fit until it does, and still throws", async () => {
    const { db, problem } = await openDb();
    const heard = vi.fn();
    const stop = onOutOfSpace(heard);
    const changed = vi.fn();
    const unsubscribe = subscribeToUnsaved(changed);

    problem.error = full();
    await expect(db.collections.saves.insert({ id: "a" })).rejects.toThrow();
    await expect(db.collections.saves.insert({ id: "a" })).rejects.toThrow();
    expect(getUnsaved()).toEqual(["game"]);
    await expect(db.collections.teams.insert({ id: "a" })).rejects.toThrow();
    expect(getUnsaved()).toEqual(["game", "team"]);
    expect(isDeviceFull()).toBe(true);
    expect(heard.mock.calls).toEqual([["game"], ["game"], ["team"]]);

    problem.error = null;
    await db.collections.saves.insert({ id: "b" });
    expect(getUnsaved()).toEqual(["team"]);
    expect(isDeviceFull()).toBe(false);
    dismissUnsaved("game");
    expect(getUnsaved()).toEqual(["team"]);
    expect(changed).toHaveBeenCalled();
    stop();
    unsubscribe();
    await db.close();
  });

  it("says nothing about a write that fails for another reason", async () => {
    const { db, problem } = await openDb();
    problem.error = new Error("broken");
    await expect(db.collections.saves.insert({ id: "a" })).rejects.toThrow();
    expect(getUnsaved()).toEqual([]);
    problem.error = null;
    await db.close();
  });
});

describe("opening the database", () => {
  it("is told apart, and forgotten once it opens", async () => {
    await expect(watchOpening(() => Promise.reject(full()))).rejects.toThrow();
    expect(getUnsaved()).toEqual(["open"]);
    await expect(watchOpening(async () => "db")).resolves.toBe("db");
    expect(getUnsaved()).toEqual([]);
  });
});

describe("a browser that erases everything", () => {
  const stubDatabases = (names: string[]) =>
    vi.stubGlobal("indexedDB", { databases: async () => names.map((name) => ({ name })) });
  /** A write that fails without naming the reason, as Chrome's last one before it erases. */
  const failWrite = async () => {
    const bulkWrite = () => Promise.reject(new Error("The transaction was aborted"));
    const storage = watchWrites({
      createStorageInstance: async () => ({ bulkWrite }),
    } as never);
    const instance = await storage.createStorageInstance({ collectionName: "saves" } as never);
    await expect(instance.bulkWrite([], "test")).rejects.toThrow("aborted");
  };
  const afterAMinute = () => vi.advanceTimersByTimeAsync(65_000);

  afterEach(() => vi.useRealTimers());

  it("is noticed after a failed write, although later writes work", async () => {
    vi.useFakeTimers();
    stubDatabases(["game--saves", "game--_rxdb_internal"]);
    await watchOpening(async () => "db");
    const heard = vi.fn();
    const stop = onOutOfSpace(heard);

    await failWrite();
    await afterAMinute();
    expect(getUnsaved()).toEqual([]);
    expect(vi.getTimerCount()).toBe(0);

    await failWrite();
    stubDatabases(["game--saves"]);
    await afterAMinute();
    expect(getUnsaved()).toEqual(["erased"]);
    expect(heard.mock.calls).toEqual([["erased"]]);
    expect(isDeviceFull()).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
    stop();
  });

  it("is noticed between two writes that both work", async () => {
    vi.useFakeTimers({ now: Date.now() + 60_000 });
    stubDatabases(["game--_rxdb_internal"]);
    await watchOpening(async () => "db");
    stubDatabases([]);
    const bulkWrite = async () => ({ error: [] });
    const storage = watchWrites({ createStorageInstance: async () => ({ bulkWrite }) } as never);
    const instance = await storage.createStorageInstance({ collectionName: "saves" } as never);
    await instance.bulkWrite([], "test");
    await vi.advanceTimersByTimeAsync(0);
    expect(getUnsaved()).toEqual(["erased"]);
  });

  it("is noticed on the next visit too, once", async () => {
    stubDatabases(["game--_rxdb_internal"]);
    await watchOpening(async () => "db");
    stubDatabases([]);
    await watchOpening(async () => "db");
    expect(getUnsaved()).toEqual(["erased"]);
    dismissUnsaved();
    stubDatabases(["game--_rxdb_internal"]);
    await watchOpening(async () => "db");
    expect(getUnsaved()).toEqual([]);
  });

  it("is not suspected on a first visit, or after starting over on purpose", async () => {
    stubDatabases([]);
    await watchOpening(async () => "db");
    expect(getUnsaved()).toEqual([]);
    expectNoDatabase();
    await watchOpening(async () => "db");
    expect(getUnsaved()).toEqual([]);
  });

  it("is not suspected in a browser that doesn't list its databases", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("indexedDB", {});
    await watchOpening(async () => "db");
    await failWrite();
    await afterAMinute();
    expect(getUnsaved()).toEqual([]);
  });
});

describe("caches", () => {
  const cacheThat = (put: () => Promise<void>) => ({ put }) as unknown as Cache;
  const file = () => new Response("file");

  it("calls a full disk by its name, whatever the browser says", async () => {
    const heard = vi.fn();
    const stop = onOutOfSpace(heard);
    const vague = new DOMException("Unexpected internal error.", "UnknownError");
    for (const error of [vague, full()]) {
      const cache = cacheThat(() => Promise.reject(error));
      await expect(keepInCache(cache, "/a", file(), "voices")).rejects.toThrow(NoSpaceError);
    }
    expect(heard.mock.calls).toEqual([["voices"], ["voices"]]);
    // Nothing of the player's was lost.
    expect(getUnsaved()).toEqual([]);
    stop();
  });

  it("passes on a lost connection as it is", async () => {
    const lost = new TypeError("network error");
    const cache = cacheThat(() => Promise.reject(lost));
    await expect(keepInCache(cache, "/a", file(), "voices")).rejects.toBe(lost);
  });

  /** As Chrome on a full disk: files can go, but not the cache around them. */
  const stubCaches = (canDeleteFiles: boolean) => {
    const files = new Set(["/a", "/b"]);
    vi.stubGlobal("caches", {
      has: async () => true,
      delete: async () => false,
      open: async () => ({
        keys: async () => [...files],
        delete: async (name: string) => canDeleteFiles && files.delete(name),
      }),
    });
  };

  it("frees the space although the cache itself can't be deleted", async () => {
    stubCaches(true);
    expect(await removeCache("voices")).toBe(true);
    stubCaches(false);
    expect(await removeCache("voices")).toBe(false);
  });
});
