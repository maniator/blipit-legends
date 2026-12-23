import { expectNoDatabase } from "./deviceSpace";

/**
 * Direct access to the IndexedDB databases behind RxDB, for when RxDB itself can't open them.
 *
 * The Dexie storage keeps one IndexedDB database per collection and schema version, named
 * `rxdb-dexie-<database>--<version>--<collection>`. While an upgrade is unfinished both the
 * old and the new version exist.
 */

const NAME_PREFIX = "rxdb-dexie-ballgame--";

const toPromise = <T>(request: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

const finished = (tx: IDBTransaction): Promise<void> =>
  new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });

export const getRawDatabaseName = (collection: string, version: number): string =>
  `${NAME_PREFIX}${version}--${collection}`;

const INTERNAL_DATABASE = getRawDatabaseName("_rxdb_internal", 0);

/** Opens a database only if it exists: a plain `open` would create it. */
const openExisting = (name: string): Promise<IDBDatabase | null> =>
  new Promise((resolve, reject) => {
    const request = indexedDB.open(name);
    let missing = false;
    request.onupgradeneeded = () => {
      missing = true;
      request.transaction?.abort();
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => (missing ? resolve(null) : reject(request.error));
  });

const withDatabase = async <T>(
  name: string,
  mode: IDBTransactionMode,
  run: (tx: IDBTransaction) => Promise<T>,
): Promise<T | null> => {
  const db = await openExisting(name);
  if (!db) return null;
  try {
    const stores = [...db.objectStoreNames];
    return stores.length > 0 ? await run(db.transaction(stores, mode)) : null;
  } finally {
    db.close();
  }
};

/** Names of all databases that hold this app's data, whatever their version. */
export const listRawDatabases = async (): Promise<string[]> => {
  // Firefox before 126 can't list databases, so look in RxDB's own list of collections there.
  if (!("databases" in indexedDB)) {
    const rows = await withDatabase(INTERNAL_DATABASE, "readonly", (tx) =>
      toPromise<{ context?: string; data?: { name: string; version: number } }[]>(
        tx.objectStore("docs").getAll(),
      ),
    );
    const collections = (rows ?? []).flatMap(({ context, data }) =>
      context === "collection" && data ? [getRawDatabaseName(data.name, data.version)] : [],
    );
    return rows ? [...new Set([INTERNAL_DATABASE, ...collections])].sort() : [];
  }
  return (await indexedDB.databases())
    .flatMap(({ name }) => (name?.startsWith(NAME_PREFIX) ? [name] : []))
    .sort();
};

/** Ids of all records in a collection's database. Empty when there is no such database. */
export const readRawRecordIds = async (name: string): Promise<Set<string>> => {
  const ids = await withDatabase(name, "readonly", (tx) =>
    toPromise(tx.objectStore("docs").getAllKeys()),
  );
  return new Set((ids ?? []).map(String));
};

/** Empties a database but leaves it in place, because RxDB may have it open. */
export const clearRawDatabase = async (name: string): Promise<void> => {
  await withDatabase(name, "readwrite", async (tx) => {
    for (const store of tx.objectStoreNames) tx.objectStore(store).clear();
    await finished(tx);
  });
};

export interface RawBackup {
  format: "ballgame-raw-backup";
  version: 1;
  createdAt: string;
  /** Rows by database name and then by store name, exactly as they are stored. */
  databases: Record<string, Record<string, unknown[]>>;
}

/** Copies every record as it is stored. Reads only. */
export const readRawBackup = async (): Promise<RawBackup> => {
  const databases: RawBackup["databases"] = {};
  for (const name of await listRawDatabases()) {
    const rows = await withDatabase(name, "readonly", async (tx) => {
      const stores = [...tx.objectStoreNames].map(
        async (store) => [store, await toPromise(tx.objectStore(store).getAll())] as const,
      );
      return Object.fromEntries(await Promise.all(stores));
    });
    databases[name] = rows ?? {};
  }
  return {
    format: "ballgame-raw-backup",
    version: 1,
    createdAt: new Date().toISOString(),
    databases,
  };
};

/**
 * Permanently deletes all of this app's records. Only ever call this when the player asks.
 *
 * The records go first and RxDB's list of collections last, so that what is left can still be
 * read if this is cut short. The empty databases are then removed, which another open tab can
 * hold up without harm.
 */
export const deleteRawDatabases = async (): Promise<void> => {
  expectNoDatabase();
  const names = (await listRawDatabases()).filter((name) => name !== INTERNAL_DATABASE);
  names.push(INTERNAL_DATABASE);
  for (const name of names) await clearRawDatabase(name);
  await Promise.all(
    names.map(
      (name) =>
        new Promise<void>((resolve, reject) => {
          const request = indexedDB.deleteDatabase(name);
          request.onsuccess = () => resolve();
          request.onblocked = () => resolve();
          request.onerror = () => reject(request.error);
        }),
    ),
  );
};
