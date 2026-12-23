import type { RxStorage } from "rxdb";

/**
 * Knows when the device has no space left for something the game wanted to keep, so that the
 * player can be told what wasn't saved. Browsers don't say how much space is really left, so
 * there is no telling before a write fails.
 */

/**
 * What wasn't saved. `open`: the database itself could not be opened. `erased`: the browser threw
 * away everything that was saved, which Chrome does when a disk has nothing left at all.
 */
export type Unsaved = "erased" | "open" | "game" | "team" | "season" | "stats";
/** Files that are nice to have. The game goes on without them, and says so where they are chosen. */
export type Download = "voices" | "offline_3d" | "announcers";

const KIND_OF: Record<string, Unsaved> = {
  erased: "erased",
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

/** The collections whose last write failed, or "open" or "erased". */
const failing = new Set<string>();
let isFull = false;
let unsaved: readonly Unsaved[] = [];
const listeners = new Set<() => void>();

const update = (): void => {
  const kinds = [...new Set([...failing].map((name) => KIND_OF[name] ?? "open"))].sort();
  if (kinds.join() === unsaved.join()) return;
  unsaved = kinds;
  listeners.forEach((notify) => notify());
};

const noteRoom = (full: boolean): void => {
  if (isFull === full) return;
  isFull = full;
  listeners.forEach((notify) => notify());
};

const noteFull = (name: string): void => {
  failing.add(name);
  // The erasing itself made room.
  if (name !== "erased") noteRoom(true);
  update();
  tellFull(KIND_OF[name] ?? "open");
};

const noteKept = (name: string): void => {
  noteRoom(false);
  if (failing.delete(name)) update();
};

/** What could not be saved for lack of space, until it could be. Empty when all is well. */
export const getUnsaved = (): readonly Unsaved[] => unsaved;

/**
 * Whether the last write of anything found no space. Something can still be unsaved when this is
 * false: a change that failed is only made up for by the next one of its kind.
 */
export const isDeviceFull = (): boolean => isFull;

/** Calls `notify` when `getUnsaved` or `isDeviceFull` changes. Returns the unsubscribe function. */
export const subscribeToUnsaved = (notify: () => void): (() => void) => {
  listeners.add(notify);
  return () => listeners.delete(notify);
};

/**
 * The player has read it, or it is about something that is over. The next write that fails tells
 * them again.
 *
 * @param kind Only this. Everything when left out.
 */
export const dismissUnsaved = (kind?: Unsaved): void => {
  for (const name of [...failing]) if (!kind || KIND_OF[name] === kind) failing.delete(name);
  update();
};

/**
 * In localStorage, which Chrome spares: there is a database on this device. Without it a page that
 * was closed or reloaded meanwhile could not tell an erased database from a first visit.
 */
const HAS_DATABASE = "ballgame:hasDatabase";
/** RxDB's own database. The app only makes it again on the next page load. */
const RXDB_OWN = /_rxdb_internal$/;
const LOOK_EVERY_MS = 2_000;
/** Chrome 159 erased everything within 20 seconds of the first write that failed. */
const LOOK_FOR_MS = 60_000;

let lookUntil = 0;
let looking: ReturnType<typeof setInterval> | undefined;

const hasMark = (): boolean => {
  try {
    return localStorage.getItem(HAS_DATABASE) !== null;
  } catch {
    return false;
  }
};
const setMark = (hasDatabase: boolean): void => {
  try {
    if (hasDatabase) localStorage.setItem(HAS_DATABASE, "1");
    else localStorage.removeItem(HAS_DATABASE);
  } catch {
    // Blocked, or full too. Then an erasure can't be noticed.
  }
};

/** Call it before deleting the database because the player asked for it. */
export const expectNoDatabase = (): void => setMark(false);

/** Notes it when the database that should be there is gone. */
const checkForErasure = async (): Promise<void> => {
  // Older browsers can't list databases.
  if (!hasMark() || typeof globalThis.indexedDB?.databases !== "function") return;
  try {
    const all = await indexedDB.databases();
    // Asked again: another tab may have started over on purpose, or have noticed it first.
    if (all.some(({ name }) => RXDB_OWN.test(name ?? "")) || !hasMark()) return;
  } catch {
    return; // The browser can't say right now. The next look may tell.
  }
  setMark(false);
  noteFull("erased");
};

/**
 * Writes work again after the browser has erased everything, so nothing else would tell. The
 * first failed write often doesn't say that the disk is full, so any failure is a reason to look.
 */
const lookForErasure = (): void => {
  if (!hasMark()) return;
  lookUntil = Date.now() + LOOK_FOR_MS;
  looking ??= setInterval(() => {
    if (Date.now() > lookUntil || !hasMark()) {
      clearInterval(looking);
      looking = undefined;
    } else void checkForErasure();
  }, LOOK_EVERY_MS);
};

const LOOK_APART_MS = 10_000;
let lastLook = 0;
/** For an erasure between two writes, neither of which fails. */
const lookNowAndThen = (): void => {
  if (Date.now() - lastLook < LOOK_APART_MS) return;
  lastLook = Date.now();
  void checkForErasure();
};

/** Runs `open`, and notes whether there was space to do it. */
export const watchOpening = async <T>(open: () => Promise<T>): Promise<T> => {
  await checkForErasure();
  try {
    const opened = await open();
    noteKept("open");
    setMark(true);
    return opened;
  } catch (error) {
    if (isOutOfSpace(error)) noteFull("open");
    lookForErasure();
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
        lookNowAndThen();
        return result;
      } catch (error) {
        if (isOutOfSpace(error)) noteFull(name);
        lookForErasure();
        throw error;
      }
    };
    return instance;
  },
});

const ROOM_CHECK = "ballgame-room-check";
const ROOM_CHECK_BYTES = 200_000;

/** Finds out whether there is room again, without waiting for something that has to be saved. */
export const checkForRoom = async (): Promise<void> => {
  if (!isFull || typeof caches === "undefined") return;
  try {
    const cache = await caches.open(ROOM_CHECK);
    await cache.put("/room", new Response(new Uint8Array(ROOM_CHECK_BYTES)));
    noteRoom(false);
  } catch {
    // Still full.
  }
  await removeCache(ROOM_CHECK).catch(() => undefined);
};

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
    lookForErasure();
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
