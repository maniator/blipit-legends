/// <reference types="vite/client" />
import {
  batterGameStatsV1CollectionConfig,
  completedGamesV1CollectionConfig,
  pitcherGameStatsV1CollectionConfig,
} from "@feat/careerStats/storage/schemaV1";
import { restoreTeamsMissingNameLowercase } from "@feat/customTeams/storage/customTeamNameIndex";
import { fillLooks } from "@feat/customTeams/storage/fillLooks";
import { fillShirtNumbers } from "@feat/customTeams/storage/fillShirtNumbers";
import {
  playersV1CollectionConfig,
  teamsV1CollectionConfig,
} from "@feat/customTeams/storage/schemaV1";
import {
  engineEventsCollectionConfig,
  engineGamesCollectionConfig,
} from "@feat/engineGames/storage/schema";
import { seasonGamesCollectionConfig } from "@feat/league/storage/seasonGamesSchema";
import { seasonPlayerStateCollectionConfig } from "@feat/league/storage/seasonPlayerStateSchema";
import { seasonsCollectionConfig } from "@feat/league/storage/seasonsSchema";
import { seasonTeamsCollectionConfig } from "@feat/league/storage/seasonTeamsSchema";
import { eventsV1CollectionConfig, savesV1CollectionConfig } from "@feat/saves/storage/schemaV1";
import { appLog } from "@shared/utils/logger";
import {
  addRxPlugin,
  createRxDatabase,
  getSingleDocument,
  newRxError,
  type RxCollection,
  type RxDatabase,
  type RxStorage,
  type RxStorageInstance,
} from "rxdb";
import {
  RxDBMigrationSchemaPlugin,
  type RxMigrationStatusDocument,
} from "rxdb/plugins/migration-schema";
import { getRxStorageDexie } from "rxdb/plugins/storage-dexie";

// Register the migration-schema plugin once at module load.
// Required for any collection that specifies `migrationStrategies`.
addRxPlugin(RxDBMigrationSchemaPlugin);

import { watchOpening, watchWrites } from "./deviceSpace";
import type {
  BatterGameStatRecord,
  CompletedGameRecord,
  EngineEventsRecord,
  EngineGameRecord,
  EventRecord,
  PitcherGameStatRecord,
  PlayerRecord,
  SaveRecord,
  SeasonGameRecord,
  SeasonPlayerStateRecord,
  SeasonRecord,
  SeasonTeamRecord,
  TeamRecord,
} from "./types";
import { NEWER_DATA_CODE, restartUnfinishedUpgrades } from "./unfinishedUpgrades";

export type DbCollections = {
  saves: RxCollection<SaveRecord>;
  events: RxCollection<EventRecord>;
  teams: RxCollection<TeamRecord>;
  players: RxCollection<PlayerRecord>;
  completedGames: RxCollection<CompletedGameRecord>;
  batterGameStats: RxCollection<BatterGameStatRecord>;
  pitcherGameStats: RxCollection<PitcherGameStatRecord>;
  seasons: RxCollection<SeasonRecord>;
  seasonTeams: RxCollection<SeasonTeamRecord>;
  seasonGames: RxCollection<SeasonGameRecord>;
  seasonPlayerState: RxCollection<SeasonPlayerStateRecord>;
  engineGames: RxCollection<EngineGameRecord>;
  engineEvents: RxCollection<EngineEventsRecord>;
};

export type BallgameDb = RxDatabase<DbCollections>;

/**
 * Restores teams hidden from the lists by a missing `nameLowercase` before anything reads
 * the DB. A failure is logged and retried on the next load; it must never block startup.
 */
async function restoreHiddenTeams(db: BallgameDb): Promise<void> {
  try {
    const restored = await restoreTeamsMissingNameLowercase(db.teams);
    if (restored > 0) appLog.log(`[db] Restored ${restored} team(s) hidden from the team lists.`);
  } catch (err: unknown) {
    appLog.warn("[db] Failed to restore hidden teams; will retry on next load:", err);
  }
}

/** Saves a shirt number for players who have none. Like above, a failure waits for the next load. */
async function giveShirtNumbers(db: BallgameDb): Promise<void> {
  try {
    const given = await fillShirtNumbers(db.players);
    if (given > 0) appLog.log(`[db] Gave ${given} player(s) a shirt number.`);
  } catch (err: unknown) {
    appLog.warn("[db] Failed to save shirt numbers; will retry on next load:", err);
  }
}

/** Saves how players look who have no look yet. A failure waits for the next load. */
async function giveLooks(db: BallgameDb): Promise<void> {
  try {
    const given = await fillLooks(db.players);
    if (given > 0) appLog.log(`[db] Saved how ${given} player(s) look.`);
  } catch (err: unknown) {
    appLog.warn("[db] Failed to save how players look; will retry on next load:", err);
  }
}

const UPGRADE_STOPPED_CODE = "UPGRADE_STOPPED";

const COLLECTION_CONFIGS = {
  saves: savesV1CollectionConfig,
  events: eventsV1CollectionConfig,
  teams: teamsV1CollectionConfig,
  players: playersV1CollectionConfig,
  completedGames: completedGamesV1CollectionConfig,
  batterGameStats: batterGameStatsV1CollectionConfig,
  pitcherGameStats: pitcherGameStatsV1CollectionConfig,
  seasons: seasonsCollectionConfig,
  seasonTeams: seasonTeamsCollectionConfig,
  seasonGames: seasonGamesCollectionConfig,
  seasonPlayerState: seasonPlayerStateCollectionConfig,
  engineGames: engineGamesCollectionConfig,
  engineEvents: engineEventsCollectionConfig,
};

const withoutAutoMigrate = <T extends Record<string, object>>(configs: T): T =>
  Object.fromEntries(
    Object.entries(configs).map(([name, config]) => [name, { ...config, autoMigrate: false }]),
  ) as T;

/**
 * Upgrades the records of every collection to its current schema version.
 *
 * RxDB does this by itself in `addCollections`, but then waits forever if the upgrade stops
 * outside the part that it watches, such as when the disk is too full to write down a failure.
 */
async function upgradeCollections(db: BallgameDb): Promise<void> {
  await Promise.all(
    Object.values(db.collections).map(async (collection) => {
      const upgrade = collection.getMigrationState();
      if (!(await upgrade.mustMigrate)) return;
      try {
        await upgrade.startMigration();
      } catch (error: unknown) {
        throw Object.assign(new Error(`The upgrade of ${collection.name} stopped`), {
          code: UPGRADE_STOPPED_CODE,
          cause: error,
        });
      }
      const result = await getSingleDocument<RxMigrationStatusDocument>(
        db.internalStore as unknown as RxStorageInstance<
          RxMigrationStatusDocument,
          unknown,
          unknown
        >,
        upgrade.statusDocId,
      );
      if (result?.data.status !== "DONE") {
        throw newRxError("DM4", { collection: collection.name, error: result?.data.error });
      }
    }),
  );
}

async function initDb(
  storage: RxStorage<unknown, unknown>,
  name = "ballgame",
): Promise<BallgameDb> {
  const db = await createRxDatabase<DbCollections>({
    name,
    storage: storage as RxStorage<object, object>,
    multiInstance: false,
    // Close any stale DB instance with the same name that might still be
    // registered in RxDB's in-process registry from a previous render cycle
    // (e.g., during PWA updates when the old epoch is still in memory while
    // the new JS initializes). Without this, RxDB can throw DB8, causing
    // initialization to fail and blocking DB usage until a subsequent retry
    // succeeds.
    closeDuplicates: true,
  });
  try {
    await restartUnfinishedUpgrades(
      db,
      Object.fromEntries(
        Object.entries(COLLECTION_CONFIGS).map(([key, { schema }]) => [key, schema.version]),
      ),
    );
    await db.addCollections(withoutAutoMigrate(COLLECTION_CONFIGS));
    await upgradeCollections(db);
    await restoreHiddenTeams(db);
    await giveShirtNumbers(db);
    await giveLooks(db);
    return db;
  } catch (err) {
    // Best-effort cleanup: close partially initialized instances so retries do
    // not inherit stale in-process handles.
    await db.close().catch(() => undefined);
    throw err;
  }
}

let dbPromise: Promise<BallgameDb> | null = null;

/** Why the data on this device can't be opened by this version of the app, if it can't. */
let upgradeError: unknown = null;
const upgradeErrorListeners = new Set<() => void>();

const setUpgradeError = (err: unknown): void => {
  upgradeError = err;
  upgradeErrorListeners.forEach((listener) => listener());
};

/** The error that kept the database from being upgraded, or null. */
export const getDbUpgradeError = (): unknown => upgradeError;

/** Calls `listener` whenever `getDbUpgradeError` changes. Returns the unsubscribe function. */
export const subscribeToDbUpgradeError = (listener: () => void): (() => void) => {
  upgradeErrorListeners.add(listener);
  return () => upgradeErrorListeners.delete(listener);
};

/**
 * FOR TESTS ONLY — closes the cached singleton DB and resets the promise so
 * the next `getDb()` call creates a fresh database instance. This allows test
 * isolation without full module reloads or exceeding RxDB's collection limit.
 */
export const _resetDbSingletonForTests = async (): Promise<void> => {
  if (dbPromise) {
    try {
      const db = await dbPromise;
      await db.close();
    } catch {
      // Ignore: DB may already be closed or the promise may have rejected.
    }
    dbPromise = null;
    setUpgradeError(null);
  }
};

/**
 * Returns true when the stored data doesn't fit this version of the app:
 * - DB6: schema hash mismatch (schema changed without bumping version)
 * - COL12: no migration strategy for a version
 * - DM*: a migration failed
 * - UPGRADE_STOPPED: an upgrade could not go on, for example because the disk is full
 * - NEWER_DATA: the data was saved by a newer version of the app
 *
 * Other errors (quota exceeded, blocked IndexedDB, etc.) can pass, so they may be retried.
 */
const UPGRADE_FAILURE_CODES = new RegExp(
  `^(DB6|COL12|DM\\d+|${UPGRADE_STOPPED_CODE}|${NEWER_DATA_CODE})$`,
);

const isUpgradeFailure = (err: unknown): boolean => {
  if (!err || typeof err !== "object") return false;
  const { code } = err as { code?: unknown };
  return typeof code === "string" && UPGRADE_FAILURE_CODES.test(code);
};

/**
 * Opens the database while no other tab does, because two tabs upgrading the same data get in
 * each other's way. A second tab waits, and then finds the upgrade finished.
 */
const openAlone = async (): Promise<BallgameDb> => {
  const open = () => watchOpening(() => initDb(watchWrites(getRxStorageDexie())));
  const locks = typeof navigator === "undefined" ? undefined : navigator.locks;
  return locks ? await locks.request("ballgame-open-db", open) : open();
};

/**
 * Returns the singleton IndexedDB-backed database instance (lazy-initialized).
 *
 * It never deletes anything. If the data can't be upgraded, this rejects until the page is
 * reloaded, and `getDbUpgradeError` lets the app tell the player.
 */
export const getDb = (): Promise<BallgameDb> => {
  if (!dbPromise) {
    dbPromise = openAlone().catch((err: unknown) => {
      if (isUpgradeFailure(err)) {
        appLog.error("[db] The stored data could not be upgraded; leaving it as it is:", err);
        setUpgradeError(err);
      } else {
        // Clear the cached promise so a future call can retry instead of reusing a rejected one.
        dbPromise = null;
      }
      throw err;
    });
  }
  return dbPromise;
};

export const savesCollection = async (): Promise<RxCollection<SaveRecord>> => (await getDb()).saves;

export const eventsCollection = async (): Promise<RxCollection<EventRecord>> =>
  (await getDb()).events;

export const teamsCollection = async (): Promise<RxCollection<TeamRecord>> => (await getDb()).teams;

export const playersCollection = async (): Promise<RxCollection<PlayerRecord>> =>
  (await getDb()).players;

export const completedGamesCollection = async (): Promise<RxCollection<CompletedGameRecord>> =>
  (await getDb()).completedGames;

export const batterGameStatsCollection = async (): Promise<RxCollection<BatterGameStatRecord>> =>
  (await getDb()).batterGameStats;

export const pitcherGameStatsCollection = async (): Promise<RxCollection<PitcherGameStatRecord>> =>
  (await getDb()).pitcherGameStats;

export const seasonsCollection = async (): Promise<RxCollection<SeasonRecord>> =>
  (await getDb()).seasons;

export const seasonTeamsCollection = async (): Promise<RxCollection<SeasonTeamRecord>> =>
  (await getDb()).seasonTeams;

export const seasonGamesCollection = async (): Promise<RxCollection<SeasonGameRecord>> =>
  (await getDb()).seasonGames;

export const seasonPlayerStateCollection = async (): Promise<
  RxCollection<SeasonPlayerStateRecord>
> => (await getDb()).seasonPlayerState;
