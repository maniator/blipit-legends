import {
  fillObjectDataBeforeInsert,
  normalizeMangoQuery,
  prepareQuery,
  type RxCollection,
  type RxDocumentData,
  writeSingle,
} from "rxdb";

/**
 * Reads and writes that go by what is on the disk. RxDB's own answer from what this tab last saw,
 * which is out of date once another tab has written, because tabs don't hear of each other.
 */

const readAll = async <T>(collection: RxCollection<T>, ids: string[]) =>
  (await collection.storageInstance.findDocumentsById(ids, true)) as RxDocumentData<T>[];

/** The documents with these ids that exist, in no particular order. */
export async function readStoredDocs<T>(collection: RxCollection<T>, ids: string[]): Promise<T[]> {
  return (await readAll(collection, ids)).filter(({ _deleted }) => !_deleted);
}

/** The documents that match, as they are on the disk. */
export async function findStoredDocs<T>(
  collection: RxCollection<T>,
  selector: Partial<Record<keyof T & string, string | number>>,
): Promise<T[]> {
  const schema = collection.schema.jsonSchema;
  const mango = { selector: { ...selector, _deleted: false } } as Parameters<
    typeof normalizeMangoQuery<T>
  >[1];
  const query = prepareQuery(schema, normalizeMangoQuery(schema, mango));
  return (await collection.storageInstance.query(query)).documents;
}

const MAX_ATTEMPTS = 5;

async function replaceStored<T>(
  collection: RxCollection<T>,
  id: string,
  next: (previous: RxDocumentData<T> | undefined) => RxDocumentData<T> | null,
): Promise<boolean> {
  for (let attempt = 1; ; attempt++) {
    const [previous] = await readAll(collection, [id]);
    const document = next(previous);
    if (!document) return false;
    try {
      await writeSingle(collection.storageInstance, { previous, document }, "write-stored");
      return true;
    } catch (err) {
      // Another tab wrote between the read and the write.
      const isConflict = (err as { status?: number } | null)?.status === 409;
      if (!isConflict || attempt === MAX_ATTEMPTS) {
        throw err instanceof Error ? err : new Error(`Could not write ${id}`, { cause: err });
      }
    }
  }
}

/**
 * Writes what `change` makes of the stored document, or of nothing when there is none yet.
 * `change` returns null to leave things as they are, and may be asked again.
 *
 * @returns Whether it wrote.
 */
export function writeStoredDoc<T>(
  collection: RxCollection<T>,
  id: string,
  change: (stored: T | undefined) => T | null,
): Promise<boolean> {
  return replaceStored(collection, id, (previous) => {
    const changed = change(previous?._deleted ? undefined : previous);
    if (!changed) return null;
    const document = fillObjectDataBeforeInsert(collection.schema, changed as RxDocumentData<T>);
    return previous ? { ...previous, ...document, _deleted: false } : document;
  });
}

/**
 * Deletes a document if it is there. RxDB keeps deleted documents on the disk with everything in
 * them, so `emptied` replaces the fields that take up space.
 */
export function removeStoredDoc<T>(
  collection: RxCollection<T>,
  id: string,
  emptied: Partial<T>,
): Promise<boolean> {
  return replaceStored(collection, id, (previous) =>
    previous && !previous._deleted ? { ...previous, ...emptied, _deleted: true } : null,
  );
}
