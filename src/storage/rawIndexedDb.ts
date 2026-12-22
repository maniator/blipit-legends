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

/** Names of all databases that hold this app's data, whatever their version. */
export const listRawDatabases = async (): Promise<string[]> =>
  (await indexedDB.databases())
    .flatMap(({ name }) => (name?.startsWith(NAME_PREFIX) ? [name] : []))
    .sort();

const withDatabase = async <T>(
  name: string,
  mode: IDBTransactionMode,
  run: (tx: IDBTransaction) => Promise<T>,
): Promise<T | null> => {
  const db = await toPromise(indexedDB.open(name));
  try {
    const stores = [...db.objectStoreNames];
    return stores.length > 0 ? await run(db.transaction(stores, mode)) : null;
  } finally {
    db.close();
  }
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

/** Permanently deletes all of this app's records. Only ever call this when the player asks. */
export const deleteRawDatabases = async (): Promise<void> => {
  for (const name of await listRawDatabases()) {
    const request = indexedDB.deleteDatabase(name);
    await new Promise<void>((resolve, reject) => {
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error(`${name} is open in another tab`));
    });
  }
};
