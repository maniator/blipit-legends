import {
  getAllCollectionDocuments,
  getPrimaryKeyOfInternalDocument,
  getSingleDocument,
  type InternalStoreDocType,
  type RxStorageInstance,
  writeSingle,
} from "rxdb";

import { clearRawDatabase, getRawDatabaseName, readRawRecordIds } from "./rawIndexedDb";

type InternalStore = RxStorageInstance<InternalStoreDocType, unknown, unknown>;

/** `code` of the error for data that was saved by a newer version of the app than this one. */
export const NEWER_DATA_CODE = "NEWER_DATA";

const isSubset = (ids: Set<string>, of: Set<string>) => [...ids].every((id) => of.has(id));

/**
 * Prepares the stored data so that RxDB upgrades it completely, whatever earlier attempts left
 * behind. Call it before the collections are added.
 *
 * RxDB copies a collection from its old version to the new one, then empties the old version.
 * After an attempt that failed or was cut short it would, left alone, either report the old
 * failure forever, or carry on after the batch that failed and then empty the only version that
 * still had those records. Here every unfinished upgrade starts again from the first record.
 *
 * An unfinished copy is emptied only when the version it was copied from still has every record
 * in it, so nothing is ever lost, also after going back to an older app and playing on.
 *
 * @throws An error with `NEWER_DATA_CODE` when records would be hidden from this app version.
 */
export async function restartUnfinishedUpgrades(
  { internalStore }: { internalStore: unknown },
  versionByCollection: Record<string, number>,
): Promise<void> {
  const store = internalStore as InternalStore;
  const stored = await getAllCollectionDocuments(store);

  for (const [collection, version] of Object.entries(versionByCollection)) {
    const versions = stored
      .filter(({ data }) => data.name === collection)
      .sort((a, b) => a.data.version - b.data.version);
    if (versions.every(({ data }) => data.version === version)) continue;

    const idsOf = (v: number) => readRawRecordIds(getRawDatabaseName(collection, v));
    const forget = (previous: (typeof versions)[number]) =>
      writeSingle(
        store,
        { previous, document: { ...previous, _deleted: true } },
        "forget-old-version",
      );

    const current = await idsOf(version);
    for (const { data } of versions.filter(({ data }) => data.version > version)) {
      if (!isSubset(await idsOf(data.version), current)) {
        throw Object.assign(new Error(`${collection} was saved by a newer version of the app`), {
          code: NEWER_DATA_CODE,
        });
      }
    }

    // The oldest version with records is the one to upgrade from. An empty one was emptied by an
    // upgrade that had copied everything but was closed before it could write that down.
    const older = versions.filter(({ data }) => data.version < version);
    let source = older.shift();
    let sourceIds = source ? await idsOf(source.data.version) : new Set<string>();
    while (source && sourceIds.size === 0) {
      await forget(source);
      source = older.shift();
      sourceIds = source ? await idsOf(source.data.version) : sourceIds;
    }
    if (!source) continue;

    // Progress first: without it the upgrade starts over, whatever happens next.
    await clearRawDatabase(
      getRawDatabaseName(
        `rx-migration-state-meta-${collection}-${source.data.version}`,
        source.data.version,
      ),
    );
    for (const copy of older) {
      if (!isSubset(await idsOf(copy.data.version), sourceIds)) continue;
      await clearRawDatabase(getRawDatabaseName(collection, copy.data.version));
      await forget(copy);
    }
    if (isSubset(current, sourceIds)) {
      await clearRawDatabase(getRawDatabaseName(collection, version));
    }

    const statusId = getPrimaryKeyOfInternalDocument(
      `${collection}-v-${version}`,
      "rx-migration-status",
    );
    const previous = await getSingleDocument(store, statusId);
    if (!previous) continue;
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
