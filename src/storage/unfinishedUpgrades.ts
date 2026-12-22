import {
  getPrimaryKeyOfInternalDocument,
  getSingleDocument,
  type InternalStoreDocType,
  type RxStorageInstance,
  writeSingle,
} from "rxdb";

import { clearRawDatabase, listRawDatabases } from "./rawIndexedDb";

type InternalStore = RxStorageInstance<InternalStoreDocType, unknown, unknown>;

/**
 * Makes RxDB start an upgrade that failed or was cut short from its first record again.
 * Call it before the collections are added.
 *
 * Left alone, RxDB does one of two harmful things with such an upgrade:
 *   - it reports the failure of last time forever, even once the app ships a fix, or
 *   - it carries on after the batch that failed. The records in that batch are then missing
 *     from the new version, and the old version, which still had them, is deleted.
 *
 * No game data is touched. Records that were already upgraded are kept, and the old version
 * stays complete until RxDB has upgraded all of it.
 */
export async function restartUnfinishedUpgrades(
  { internalStore }: { internalStore: unknown },
  versionByCollection: Record<string, number>,
): Promise<void> {
  const store = internalStore as InternalStore;

  for (const [collection, version] of Object.entries(versionByCollection)) {
    if (version === 0) continue;
    const statusId = getPrimaryKeyOfInternalDocument(
      `${collection}-v-${version}`,
      "rx-migration-status",
    );
    const previous = await getSingleDocument(store, statusId);
    if (!previous || previous.data.status === "DONE") continue;

    // Progress first: without it the upgrade starts over, whatever happens next.
    const progress = new RegExp(`--rx-migration-state-meta-${collection}-\\d+$`);
    for (const name of await listRawDatabases()) {
      if (progress.test(name)) await clearRawDatabase(name);
    }

    const { error: _error, ...data } = previous.data;
    await writeSingle(
      store,
      {
        previous,
        document: {
          ...previous,
          data: { ...data, status: "RUNNING", count: { total: 0, handled: 0, percent: 0 } },
        },
      },
      "restart-unfinished-upgrade",
    );
  }
}
