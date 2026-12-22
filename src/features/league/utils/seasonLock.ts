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
  const run = async (): Promise<T> =>
    globalThis.navigator?.locks ? await navigator.locks.request(LOCK_NAME, task) : await task();
  waiting++;
  const result = lastTask.then(run).finally(() => waiting--);
  lastTask = result.catch(() => undefined);
  return result;
}

/** Like `withSeasonLock`, but skips the task when it would have to wait. */
export async function withSeasonLockIfFree(task: () => Promise<void>): Promise<void> {
  if (waiting > 0) return;
  const locks = globalThis.navigator?.locks;
  const heldByAnotherTab = (await locks?.query())?.held?.some(({ name }) => name === LOCK_NAME);
  if (!heldByAnotherTab) await withSeasonLock(task);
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
