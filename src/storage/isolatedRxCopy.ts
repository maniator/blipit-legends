import type { BallgameDb, DbCollections } from "./db";
import type { BallgameDexieDb } from "./dexieDb";

const COLLECTIONS = [
  "saves",
  "events",
  "teams",
  "players",
  "completedGames",
  "batterGameStats",
  "pitcherGameStats",
  "seasons",
  "seasonTeams",
  "seasonGames",
  "seasonPlayerState",
  "engineGames",
  "engineEvents",
] as const satisfies readonly (keyof DbCollections)[];

type CollectionName = (typeof COLLECTIONS)[number];
type Row = Record<string, unknown> & { id: string };

/** Only evidence that this isolated copy completed; not an authority or cutover marker. */
export const ISOLATED_COPY_MARKER = "isolated-rxdb-copy";

function assertPlain(value: unknown, ancestors = new Set<object>()): void {
  if (value === null || ["string", "number", "boolean", "undefined"].includes(typeof value)) return;
  if (typeof value !== "object") throw new Error("Unsupported source value");
  const prototype = Object.getPrototypeOf(value);
  if (
    (!Array.isArray(value) && prototype !== null && Object.getPrototypeOf(prototype) !== null) ||
    Object.getOwnPropertySymbols(value).length > 0 ||
    ancestors.has(value)
  ) {
    throw new Error("Unsupported source value");
  }
  ancestors.add(value);
  for (const child of Object.values(value)) assertPlain(child, ancestors);
  ancestors.delete(value);
}

function sameValue(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (a === null || b === null || typeof a !== "object" || typeof b !== "object") return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a) && Array.isArray(b) && a.length !== b.length) return false;
  const left = a as Record<string, unknown>;
  const right = b as Record<string, unknown>;
  const keys = Object.keys(left);
  return (
    keys.length === Object.keys(right).length &&
    keys.every((key) => Object.hasOwn(right, key) && sameValue(left[key], right[key]))
  );
}

function assertNames(actual: string[], expected: readonly string[], label: string): void {
  if (
    actual.length !== expected.length ||
    [...actual].sort().some((name, i) => name !== [...expected].sort()[i])
  ) {
    throw new Error(`Unexpected ${label} collections`);
  }
}

/**
 * Isolated experiment only. The caller must quiesce every source writer, open a fresh source
 * instance afterward to avoid stale cached documents, and keep writers quiescent until this
 * returns. The boolean acknowledges that precondition; it does not prove it. This function cannot
 * fence old tabs and is not safe to wire into production or a cutover.
 *
 * Copies live logical RxDB documents, excluding RxDB metadata and tombstones. Attachments are
 * unsupported and cause failure. The empty destination, all copies, readback checks, and the
 * isolated marker share one IndexedDB transaction. It never writes to the source.
 */
export async function copyRxCollectionsForTesting(
  source: BallgameDb,
  destination: BallgameDexieDb,
  { sourceQuiesced }: { sourceQuiesced: true },
): Promise<void> {
  if (sourceQuiesced !== true) throw new Error("Source quiescence must be acknowledged");
  assertNames(Object.keys(source.collections), COLLECTIONS, "source");
  assertNames(
    destination.tables.map((table) => table.name),
    [...COLLECTIONS, "migrationMetadata"],
    "destination",
  );

  const rows = {} as Record<CollectionName, Row[]>;
  for (const name of COLLECTIONS) {
    const docs = await source.collections[name].find().exec();
    const ids = new Set<string>();
    rows[name] = docs.map((doc) => {
      const {
        _deleted,
        _attachments,
        _meta: _ignoredMeta,
        _rev: _ignoredRev,
        ...data
      } = doc.toMutableJSON(true);
      if (
        _deleted !== false ||
        !_attachments ||
        Object.keys(_attachments).length !== 0 ||
        typeof data.id !== "string" ||
        data.id !== doc.primary ||
        ids.has(data.id)
      ) {
        throw new Error(`Inconsistent source document in ${name}`);
      }
      ids.add(data.id);
      assertPlain(data);
      return data as Row;
    });
  }

  await destination.transaction("rw", destination.tables, async () => {
    for (const table of destination.tables) {
      if ((await table.count()) !== 0)
        throw new Error(`Destination table ${table.name} is not empty`);
    }

    for (const name of COLLECTIONS) {
      const table = destination.table<Row, string>(name);
      const expected = rows[name];
      if (expected.length > 0) await table.bulkAdd(structuredClone(expected));
      const copied = await table.bulkGet(expected.map(({ id }) => id));
      for (const row of copied) assertPlain(row);
      if (
        (await table.count()) !== expected.length ||
        copied.some((row, i) => !sameValue(row, expected[i]))
      ) {
        throw new Error(`Destination verification failed for ${name}`);
      }
    }
    await destination.migrationMetadata.add({
      id: ISOLATED_COPY_MARKER,
      value: {
        kind: "isolated-test-copy",
        counts: Object.fromEntries(COLLECTIONS.map((name) => [name, rows[name].length])),
      },
    });
  });
}
