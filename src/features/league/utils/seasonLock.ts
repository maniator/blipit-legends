import type { SeasonGameRecord, SeasonRecord } from "@feat/league/storage/types";
import { normalizeMangoQuery, prepareQuery, type RxCollection } from "rxdb";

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
  const query = prepareQuery(schema, normalizeMangoQuery(schema, { selector }));
  const { documents } = await collection.storageInstance.query(query);
  return documents as T[];
}

const CONFLICT_RETRIES = 10;
const CONFLICT_WAIT_MS = 50;

/**
 * Patches a document as it is stored now. When another tab wrote to it first, it waits for that
 * change to arrive here and tries again.
 *
 * It does what RxDB's `incrementalPatch` is for. That one must not be used: after a single failed
 * write, all later ones wait forever.
 */
export async function patchLatest<T>(
  doc: { getLatest(): { patch(patch: Partial<T>): Promise<unknown> } },
  patch: Partial<T>,
): Promise<void> {
  for (let attempt = 0; ; attempt++) {
    try {
      await doc.getLatest().patch(patch);
      return;
    } catch (err) {
      const isConflict = (err as { code?: string } | null)?.code === "CONFLICT";
      if (!isConflict || attempt >= CONFLICT_RETRIES) throw err;
      await new Promise((resolve) => setTimeout(resolve, CONFLICT_WAIT_MS));
    }
  }
}

/** Whether the season can still be played, also when another tab has just abandoned it. */
export async function isSeasonActive(db: BallgameDb, seasonId: string): Promise<boolean> {
  const [season] = await readStored<SeasonRecord>(db.seasons, { id: seasonId });
  return season?.status === "active";
}

/**
 * @throws When another tab has played on in the season since this tab read it. Continuing from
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
      ({ currentGameDay, status }) =>
        knownSeason?.currentGameDay === currentGameDay && knownSeason.status === status,
    );
  if (!isUpToDate) {
    throw new Error("This season was played in another tab. Reload the page to continue here.");
  }
}
