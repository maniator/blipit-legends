import type { RxStorage } from "rxdb";

/**
 * Knows when the device has no space left for something the game wanted to keep, so that the
 * player can be told what wasn't saved. Browsers don't say how much space is really left, so
 * there is no telling before a write fails.
 */

/** What wasn't saved. `open`: the database itself could not be opened. */
export type Unsaved = "open" | "game" | "team" | "season" | "stats";
/** Files that are nice to have. The game goes on without them, and says so where they are chosen. */
export type Download = "voices" | "offline_3d" | "announcers";

const KIND_OF: Record<string, Unsaved> = {
  saves: "game",
  events: "game",
  engineGames: "game",
  engineEvents: "game",
  teams: "team",
  players: "team",
  completedGames: "stats",
  batterGameStats: "stats",
  pitcherGameStats: "stats",
  seasons: "season",
  seasonTeams: "season",
  seasonGames: "season",
  seasonPlayerState: "season",
};

/**
 * What browsers say. QuotaExceededError is only the usual name: with the disk itself full, Chrome
 * 159 says "UnknownError ... FILE_ERROR_NO_SPACE" at the first write that fails, and closes the
 * connection. After that it says "QuotaExceededError: Encountered full disk while opening", and
 * for large records "DataError: Failed to write blobs (IOError)". Safari: "database or disk is
 * full". The first three were seen on a small disk filled on purpose.
 */
const DISK_IS_FULL = /quota|no_space|no space left|full disk|disk is full|failed to write blobs/i;
/** Libraries put the browser's error inside their own, but never this deep. */
const DEEPEST = 5;

export const isOutOfSpace = (error: unknown): boolean => {
  let current = error;
  for (let depth = 0; depth < DEEPEST && current && typeof current === "object"; depth++) {
    const { name, message, inner, cause } = current as Record<string, unknown>;
    if (DISK_IS_FULL.test(`${name} ${message}`)) return true;
    current = inner ?? cause;
  }
  return false;
};

const fullListeners = new Set<(what: Unsaved | Download) => void>();

/** Calls `listener` every time something doesn't fit. Returns the unsubscribe function. */
export const onOutOfSpace = (listener: (what: Unsaved | Download) => void): (() => void) => {
  fullListeners.add(listener);
  return () => fullListeners.delete(listener);
};

const tellFull = (what: Unsaved | Download): void =>
  fullListeners.forEach((listener) => listener(what));

/** The collections whose last write failed, or "open". */
const failing = new Set<string>();
let unsaved: readonly Unsaved[] = [];
const listeners = new Set<() => void>();

const update = (): void => {
  const kinds = [...new Set([...failing].map((name) => KIND_OF[name] ?? "open"))].sort();
  if (kinds.join() === unsaved.join()) return;
  unsaved = kinds;
  listeners.forEach((notify) => notify());
};

const noteFull = (name: string): void => {
  failing.add(name);
  update();
  tellFull(KIND_OF[name] ?? "open");
};

const noteKept = (name: string): void => {
  if (failing.delete(name)) update();
};

/** What could not be saved for lack of space, until it could be. Empty when all is well. */
export const getUnsaved = (): readonly Unsaved[] => unsaved;

export const subscribeToUnsaved = (notify: () => void): (() => void) => {
  listeners.add(notify);
  return () => listeners.delete(notify);
};

/** The player has read it. The next write that fails tells them again. */
export const dismissUnsaved = (): void => {
  failing.clear();
  update();
};

/** Runs `open`, and notes whether there was space to do it. */
export const watchOpening = async <T>(open: () => Promise<T>): Promise<T> => {
  try {
    const opened = await open();
    noteKept("open");
    return opened;
  } catch (error) {
    if (isOutOfSpace(error)) noteFull("open");
    throw error;
  }
};

/** The same storage, which also notes the writes that fail for lack of space. */
export const watchWrites = <Internals, Options>(
  storage: RxStorage<Internals, Options>,
): RxStorage<Internals, Options> => ({
  name: storage.name,
  rxdbVersion: storage.rxdbVersion,
  async createStorageInstance(params) {
    const instance = await storage.createStorageInstance(params);
    const { collectionName: name } = params;
    // RxDB keeps notes of its own, which mean nothing to a player.
    if (!(name in KIND_OF)) return instance;
    const write = instance.bulkWrite.bind(instance);
    instance.bulkWrite = async (rows, context) => {
      try {
        const result = await write(rows, context);
        noteKept(name);
        return result;
      } catch (error) {
        if (isOutOfSpace(error)) noteFull(name);
        throw error;
      }
    };
    return instance;
  },
});

/** Thrown by `keepInCache` when there is no space for the file. */
export class NoSpaceError extends Error {
  constructor(cause: unknown) {
    super("There is no space left on this device", { cause });
    this.name = "NoSpaceError";
  }
}

/**
 * Puts a downloaded file in a cache.
 *
 * @throws NoSpaceError when the device is full.
 */
export const keepInCache = async (
  cache: Cache,
  url: string,
  response: Response,
  what: Download,
): Promise<void> => {
  try {
    await cache.put(url, response);
  } catch (error) {
    // On a full disk Chrome only says "Unexpected internal error" here.
    const isFull = isOutOfSpace(error) || (error as Error | null)?.name === "UnknownError";
    if (!isFull) throw error;
    tellFull(what);
    throw new NoSpaceError(error);
  }
};

/**
 * Deletes a cache and frees its space. On a full disk Chrome refuses to delete a whole cache
 * (`caches.delete` answers false), but still deletes the files in it one at a time.
 *
 * @returns Whether it is gone.
 */
export const removeCache = async (name: string): Promise<boolean> => {
  if (!(await caches.has(name))) return true;
  const cache = await caches.open(name);
  const files = await cache.keys();
  await Promise.all(files.map((file) => cache.delete(file)));
  await caches.delete(name);
  return !(await caches.has(name)) || (await (await caches.open(name)).keys()).length === 0;
};
