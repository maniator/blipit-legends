import type { SeasonGameRecord, SeasonRecord } from "@feat/league/storage/types";
import {
  normalizeMangoQuery,
  prepareQuery,
  type RxCollection,
  type RxDocument,
  type RxDocumentData,
  writeSingle,
} from "rxdb";

import type { BallgameDb } from "@storage/db";

const LOCK_NAME = "ballgame-season";

let lastTask: Promise<unknown> = Promise.resolve();
let waiting = 0;

/**
 * Runs `task` while nothing else plays or settles season games, in this tab or another one.
 * Games must be played in order, because each one decides who is rested for the next.
 *
 * Don't call it from inside a task: the inner call would wait for the outer one forever.
 */
export function withSeasonLock<T>(task: () => Promise<T>): Promise<T> {
  // Browsers without the Web Locks API still get turns within the tab.
  return takeTurn(async () =>
    globalThis.navigator?.locks ? await navigator.locks.request(LOCK_NAME, task) : await task(),
  );
}

/** Like `withSeasonLock`, but skips the task when it would have to wait. */
export async function withSeasonLockIfFree(task: () => Promise<void>): Promise<void> {
  if (waiting > 0) return;
  await takeTurn(async () => {
    const locks = globalThis.navigator?.locks;
    if (!locks) return task();
    await locks.request(LOCK_NAME, { ifAvailable: true }, async (lock) => {
      if (lock) await task();
    });
  });
}

function takeTurn<T>(run: () => Promise<T>): Promise<T> {
  waiting++;
  const result = lastTask.then(run).finally(() => waiting--);
  lastTask = result.catch(() => undefined);
  return result;
}

/**
 * Reads documents from the disk. A normal query answers from what this tab already knows, which
 * is out of date when another tab has played on.
 */
export async function readStored<T>(
  collection: RxCollection,
  selector: Record<string, unknown>,
): Promise<T[]> {
  const schema = collection.schema.jsonSchema;
  const query = prepareQuery(
    schema,
    normalizeMangoQuery(schema, { selector: { ...selector, _deleted: false } }),
  );
  const { documents } = await collection.storageInstance.query(query);
  return documents as T[];
}

const MAX_WRITE_ATTEMPTS = 5;

/**
 * Patches a document as it is on the disk now, whatever this tab last knew of it. A normal `patch`
 * keeps failing once another tab has written to the document, because tabs don't hear of each
 * other's writes.
 *
 * `patch` can also work the changes out from the stored document.
 *
 * `onlyIf` is asked about the stored document right before each try to write, for changes that no
 * longer make sense after something another tab did.
 *
 * RxDB's `incrementalPatch` must not be used either: after a single failed write, all later ones
 * wait forever.
 *
 * @returns Whether it wrote, which is false only when `onlyIf` said no.
 */
export async function patchStored<T>(
  { primary: id, collection }: RxDocument<T>,
  patch: Partial<NoInfer<T>> | ((stored: NoInfer<T>) => Partial<NoInfer<T>>),
  onlyIf: (stored: NoInfer<T>) => boolean = () => true,
): Promise<boolean> {
  for (let attempt = 1; ; attempt++) {
    const stored = await collection.storageInstance.findDocumentsById([id], false);
    const [previous] = stored as RxDocumentData<T>[];
    if (!previous) throw new Error(`Nothing to patch: ${id} is gone`);
    if (!onlyIf(previous)) return false;
    try {
      const changes = typeof patch === "function" ? patch(previous) : patch;
      const document = { ...previous, ...changes };
      await writeSingle(collection.storageInstance, { previous, document }, "patch-stored");
      return true;
    } catch (err) {
      // Another tab wrote between the read and the write.
      const isConflict = (err as { status?: number } | null)?.status === 409;
      if (!isConflict || attempt === MAX_WRITE_ATTEMPTS) {
        throw err instanceof Error ? err : new Error(`Could not write ${id}`, { cause: err });
      }
    }
  }
}

/** Whether the season can still be played, also when another tab has just abandoned it. */
export async function isSeasonActive(db: BallgameDb, seasonId: string): Promise<boolean> {
  const [season] = await readStored<SeasonRecord>(db.seasons, { id: seasonId });
  return season?.status === "active";
}

/**
 * @throws When another tab has played on in the season, or picked a team to manage, since this tab read it. Continuing from
 * old data would replace results that are already final.
 */
export async function assertSeasonUpToDate(db: BallgameDb, seasonId: string): Promise<void> {
  const [storedGames, storedSeasons] = await Promise.all([
    readStored<SeasonGameRecord>(db.seasonGames, { seasonId }),
    readStored<SeasonRecord>(db.seasons, { id: seasonId }),
  ]);
  // Looking documents up by id gives them as this tab last saw them; other queries may not.
  const [knownGames, knownSeason] = await Promise.all([
    db.seasonGames.findByIds(storedGames.map(({ id }) => id)).exec(),
    db.seasons.findOne(seasonId).exec(),
  ]);
  const isUpToDate =
    storedGames.every(({ id, status }) => knownGames.get(id)?.status === status) &&
    storedSeasons.every(
      ({ currentGameDay, status, userCustomTeamId }) =>
        knownSeason?.currentGameDay === currentGameDay &&
        knownSeason.status === status &&
        // Otherwise this tab would play the games of a team that is now managed in the other one.
        (knownSeason.userCustomTeamId ?? null) === (userCustomTeamId ?? null),
    );
  if (!isUpToDate) {
    throw new Error("This season changed in another tab. Reload the page to continue here.");
  }
}
