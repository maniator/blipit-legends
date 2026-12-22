/**
 * What happens to a player's data when an app update can't upgrade the database. Uses the real
 * Dexie storage and real records, with a teams upgrade that is made to fail.
 */
import "fake-indexeddb/auto";

import { teamsV1CollectionConfig } from "@feat/customTeams/storage/schemaV1";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type DbModule = typeof import("./db");
type Doc = Record<string, unknown>;
type Strategy = (doc: Doc) => Doc;

const TEAM_COUNT = 60;
/** The version that teams are stored under today, before the upgrades tested here. */
const TEAMS_VERSION = teamsV1CollectionConfig.schema.version;
const TEAMS_SCHEMA = "@feat/customTeams/storage/schemaV1";

/** A game in progress on the new engine, with a half inning that is over. */
const ENGINE_GAME = {
  id: "g_1",
  seasonGameId: "",
  status: "live" as const,
  updated: 5,
  format: 1,
  body: { game: { format: 1, snapshot: "state" }, app: { name: "A game" } } as never,
};
const HALF_INNING = {
  id: "g_1:1:0",
  gameId: "g_1",
  inning: 1,
  batting: 0 as const,
  events: [{ kind: "pitch" }] as never,
};

const failsOnOneTeam: Strategy = (doc) => {
  if (doc.id === "ct_30") throw new Error("this team can't be upgraded");
  return doc;
};
const works: Strategy = (doc) => ({ ...doc, slug: "upgraded" });

const openModules: DbModule[] = [];

const bump = <T extends { schema: { version: number } }>(
  config: T,
  [strategy, ...later]: Strategy[] = [],
): T => {
  if (!strategy) return config;
  const version = config.schema.version + 1;
  const { migrationStrategies } = config as { migrationStrategies?: Record<number, Strategy> };
  const bumped = {
    ...config,
    schema: { ...config.schema, version },
    migrationStrategies: { ...migrationStrategies, [version]: strategy },
  };
  return bump(bumped, later);
};

/**
 * Loads the app's database module afresh, as opening the page does. With `teams` or `players`
 * the app is a newer version that upgrades that collection, one version for each strategy.
 */
const loadApp = async (
  upgrades: { teams?: Strategy[]; players?: Strategy[] } = {},
): Promise<DbModule> => {
  vi.resetModules();
  vi.doMock(TEAMS_SCHEMA, async (importActual) => {
    const actual = await importActual<typeof import("@feat/customTeams/storage/schemaV1")>();
    return {
      ...actual,
      teamsV1CollectionConfig: bump(actual.teamsV1CollectionConfig, upgrades.teams),
      playersV1CollectionConfig: bump(actual.playersV1CollectionConfig, upgrades.players),
    };
  });
  const dbModule = await import("./db");
  openModules.push(dbModule);
  return dbModule;
};

const closeApp = (app: DbModule) => app._resetDbSingletonForTests();

/** An older version of the app in which someone has teams, a finished game and a season. */
const fillDatabase = async () => {
  const app = await loadApp();
  const db = await app.getDb();
  const at = "2026-01-01T00:00:00.000Z";
  await db.teams.bulkInsert(
    Array.from({ length: TEAM_COUNT }, (_, i) => ({
      id: `ct_${i}`,
      schemaVersion: 1,
      createdAt: at,
      updatedAt: at,
      name: `Team ${i}`,
      nameLowercase: `team ${i}`,
      metadata: {},
    })),
  );
  await db.completedGames.insert({
    id: "game_1",
    playedAt: 1,
    seed: "s",
    rngState: null,
    homeTeamId: "ct_1",
    awayTeamId: "ct_2",
    homeScore: 3,
    awayScore: 2,
    innings: 9,
    schemaVersion: 1,
  });
  await db.seasons.insert({
    id: "s_1",
    name: "Season",
    status: "active",
    createdAt: 1,
    preset: "mini",
    seasonLength: "sprint",
    masterSeed: "m",
    leagues: [],
    currentGameDay: 5,
    rulesetVersion: 1,
  });
  await db.engineGames.insert(ENGINE_GAME);
  await db.engineEvents.insert(HALF_INNING);
  await closeApp(app);
};

const expectEverythingBack = async (app: DbModule) => {
  const db = await app.getDb();
  const teams = await db.teams.find().exec();
  expect(teams.map((team) => team.id).sort()).toEqual(
    Array.from({ length: TEAM_COUNT }, (_, i) => `ct_${i}`).sort(),
  );
  expect(await db.completedGames.count().exec()).toBe(1);
  expect((await db.seasons.findOne("s_1").exec())?.currentGameDay).toBe(5);
  expect((await db.engineGames.findOne("g_1").exec())?.toJSON()).toEqual(ENGINE_GAME);
  expect((await db.engineEvents.findOne(HALF_INNING.id).exec())?.toJSON()).toEqual(HALF_INNING);
};

/** Number of teams in the raw copy, by the schema version they are stored under. */
const rawTeamCounts = async () => {
  const { readRawBackup } = await import("./rawIndexedDb");
  const { databases } = await readRawBackup();
  return Object.fromEntries(
    Object.entries(databases).flatMap(([name, stores]) => {
      const version = /--(\d+)--teams$/.exec(name)?.[1];
      return version ? [[version, stores.docs.length]] : [];
    }),
  );
};

beforeEach(async () => {
  localStorage.clear();
  await fillDatabase();
});

afterEach(async () => {
  for (const app of openModules.splice(0)) await closeApp(app).catch(() => undefined);
  vi.doUnmock(TEAMS_SCHEMA);
  vi.resetModules();
  // Emptied and not deleted, because Dexie can't reopen a deleted database on the same page.
  const { clearRawDatabase, listRawDatabases } = await import("./rawIndexedDb");
  for (const name of await listRawDatabases()) await clearRawDatabase(name);
});

describe("a database upgrade that fails", () => {
  it("keeps every record and says what happened, until the page is reloaded", async () => {
    const app = await loadApp({ teams: [failsOnOneTeam] });
    const listener = vi.fn();
    app.subscribeToDbUpgradeError(listener);

    await expect(app.getDb()).rejects.toMatchObject({ code: "DM4" });
    await expect(app.getDb()).rejects.toMatchObject({ code: "DM4" });

    expect(listener).toHaveBeenCalledTimes(1);
    expect(app.getDbUpgradeError()).toMatchObject({ code: "DM4" });
    expect(await rawTeamCounts()).toMatchObject({ [TEAMS_VERSION]: TEAM_COUNT });
  });

  it("brings everything back once a version with a working upgrade is opened", async () => {
    for (let visit = 0; visit < 3; visit++) {
      const broken = await loadApp({ teams: [failsOnOneTeam] });
      await expect(broken.getDb()).rejects.toMatchObject({ code: "DM4" });
      await closeApp(broken);
    }

    const fixed = await loadApp({ teams: [works] });
    await expectEverythingBack(fixed);
    expect(fixed.getDbUpgradeError()).toBeNull();
    // The strategy that works was used for every team, not only for the one that failed.
    const upgraded = await (await fixed.getDb()).teams
      .find({ selector: { slug: "upgraded" } })
      .exec();
    expect(upgraded).toHaveLength(TEAM_COUNT);
  });

  it("brings everything back when another collection was upgraded before the failure", async () => {
    const broken = await loadApp({ teams: [failsOnOneTeam], players: [(doc) => doc] });
    await expect(broken.getDb()).rejects.toMatchObject({ code: "DM4" });
    await closeApp(broken);

    await expectEverythingBack(await loadApp({ teams: [works], players: [(doc) => doc] }));
  });

  it("brings everything back when the fix is shipped as the next version", async () => {
    const broken = await loadApp({ teams: [failsOnOneTeam] });
    await expect(broken.getDb()).rejects.toMatchObject({ code: "DM4" });
    await closeApp(broken);

    for (let visit = 0; visit < 2; visit++) {
      const fixed = await loadApp({ teams: [works, works] });
      await expectEverythingBack(fixed);
      await closeApp(fixed);
    }
  });

  it("keeps what was changed in the old version after going back to it", async () => {
    const broken = await loadApp({ teams: [failsOnOneTeam] });
    await expect(broken.getDb()).rejects.toMatchObject({ code: "DM4" });
    await closeApp(broken);

    const old = await loadApp();
    await expectEverythingBack(old);
    const { teams } = await old.getDb();
    await (await teams.findOne("ct_1").exec())!.patch({ name: "Renamed" });
    await (await teams.findOne("ct_2").exec())!.remove();
    await closeApp(old);

    const fixed = await (await loadApp({ teams: [works] })).getDb();
    expect(await fixed.teams.count().exec()).toBe(TEAM_COUNT - 1);
    expect(await fixed.teams.findOne("ct_2").exec()).toBeNull();
    expect((await fixed.teams.findOne("ct_1").exec())?.name).toBe("Renamed");
  });

  it("loses nothing when the app closed after copying but before noting it", async () => {
    const upgraded = await loadApp({ teams: [works] });
    await expectEverythingBack(upgraded);
    const internal = (await upgraded.getDb()).internalStore;
    const old = (await internal.findDocumentsById([`collection|teams-${TEAMS_VERSION}`], true))[0];
    const status = (
      await internal.findDocumentsById([`rx-migration-status|teams-v-${TEAMS_VERSION + 1}`], false)
    )[0];
    await internal.bulkWrite(
      [
        { previous: old, document: { ...old, _deleted: false } },
        { previous: status, document: { ...status, data: { ...status.data, status: "RUNNING" } } },
      ],
      "test",
    );
    await closeApp(upgraded);

    await expectEverythingBack(await loadApp({ teams: [works] }));
    for (const app of openModules.splice(0)) await closeApp(app);
    await expectEverythingBack(await loadApp({ teams: [works, works] }));
  });

  it("says so when the data was already upgraded by a newer version of the app", async () => {
    const newer = await loadApp({ teams: [works] });
    await expectEverythingBack(newer);
    await closeApp(newer);

    const old = await loadApp();
    await expect(old.getDb()).rejects.toMatchObject({ code: "NEWER_DATA" });
    expect(old.getDbUpgradeError()).toMatchObject({ code: "NEWER_DATA" });
    await closeApp(old);

    await expectEverythingBack(await loadApp({ teams: [works] }));
  });

  it("reports an upgrade that stops where RxDB doesn't watch, instead of waiting forever", async () => {
    const app = await loadApp({ teams: [works] });
    const { RxMigrationState } = await import("rxdb/plugins/migration-schema");
    vi.spyOn(RxMigrationState.prototype, "countAllDocuments").mockRejectedValueOnce(
      new Error("the disk can't be read"),
    );

    await expect(app.getDb()).rejects.toMatchObject({ code: "UPGRADE_STOPPED" });
    expect(app.getDbUpgradeError()).toMatchObject({ code: "UPGRADE_STOPPED" });
    vi.restoreAllMocks();
    await closeApp(app);

    await expectEverythingBack(await loadApp({ teams: [works] }));
  });

  it("works in a browser that can't list its databases", async () => {
    const databases = indexedDB.databases;
    Reflect.deleteProperty(Object.getPrototypeOf(indexedDB), "databases");
    try {
      expect("databases" in indexedDB).toBe(false);
      const broken = await loadApp({ teams: [failsOnOneTeam] });
      await expect(broken.getDb()).rejects.toMatchObject({ code: "DM4" });
      await closeApp(broken);
      expect(await rawTeamCounts()).toMatchObject({ [TEAMS_VERSION]: TEAM_COUNT });
      await expectEverythingBack(await loadApp({ teams: [works] }));
    } finally {
      Object.getPrototypeOf(indexedDB).databases = databases;
    }
  });

  it("stays usable after the upgrade has finished", async () => {
    const first = await loadApp({ teams: [works] });
    await expectEverythingBack(first);
    await (await (await first.getDb()).teams.findOne("ct_1").exec())!.patch({ name: "Renamed" });
    await closeApp(first);

    const second = await loadApp({ teams: [works] });
    await expectEverythingBack(second);
    expect((await (await second.getDb()).teams.findOne("ct_1").exec())?.name).toBe("Renamed");
  });
});

describe("other ways an update used to erase everything", () => {
  it("keeps the data when a schema changed without a new version", async () => {
    vi.resetModules();
    vi.doMock(TEAMS_SCHEMA, async (importActual) => {
      const actual = await importActual<typeof import("@feat/customTeams/storage/schemaV1")>();
      const { schema } = actual.teamsV1CollectionConfig;
      const properties = { ...schema.properties, extra: { type: "string" } };
      return {
        ...actual,
        teamsV1CollectionConfig: {
          ...actual.teamsV1CollectionConfig,
          schema: { ...schema, properties },
        },
      };
    });
    const broken = await import("./db");
    openModules.push(broken);

    await expect(broken.getDb()).rejects.toMatchObject({ code: "DB6" });
    expect(broken.getDbUpgradeError()).toMatchObject({ code: "DB6" });
    await closeApp(broken);

    await expectEverythingBack(await loadApp());
  });

  it("keeps the data of someone who last played with an old schema epoch", async () => {
    localStorage.setItem("ballgame:schemaEpoch", "v1.0");

    await expectEverythingBack(await loadApp());
  });
});

describe("errors that are not a failed upgrade", () => {
  it("tries again after an error that can pass", async () => {
    vi.resetModules();
    vi.doMock("rxdb", async (importActual) => {
      const actual = await importActual<typeof import("rxdb")>();
      const createRxDatabase = vi.fn(actual.createRxDatabase).mockRejectedValueOnce({
        code: "DB8",
      });
      return { ...actual, createRxDatabase };
    });
    const app = await import("./db");
    openModules.push(app);

    await expect(app.getDb()).rejects.toMatchObject({ code: "DB8" });
    expect(app.getDbUpgradeError()).toBeNull();
    await expectEverythingBack(app);
    vi.doUnmock("rxdb");
  });

  it("still opens when hidden teams can't be restored", async () => {
    vi.resetModules();
    vi.doMock("@feat/customTeams/storage/customTeamNameIndex", () => ({
      restoreTeamsMissingNameLowercase: vi.fn().mockRejectedValue({ code: "DM4" }),
    }));
    const app = await import("./db");
    openModules.push(app);

    await expectEverythingBack(app);
    expect(app.getDbUpgradeError()).toBeNull();
    vi.doUnmock("@feat/customTeams/storage/customTeamNameIndex");
  });
});

describe("saving shirt numbers", () => {
  const FILL = "@feat/customTeams/storage/fillShirtNumbers";
  afterEach(() => vi.doUnmock(FILL));

  it("doesn't touch a database that could not be upgraded", async () => {
    const fillShirtNumbers = vi.fn();
    vi.doMock(FILL, () => ({ fillShirtNumbers }));
    const app = await loadApp({ teams: [failsOnOneTeam] });
    await expect(app.getDb()).rejects.toBeTruthy();
    expect(fillShirtNumbers).not.toHaveBeenCalled();
  });

  it("still opens when they can't be saved", async () => {
    vi.doMock(FILL, () => ({
      fillShirtNumbers: vi.fn().mockRejectedValue(new Error("disk full")),
    }));
    const app = await loadApp();
    await expectEverythingBack(app);
    expect(app.getDbUpgradeError()).toBeNull();
  });
});

describe("erasing everything", () => {
  it("leaves nothing behind and lets the app start afresh", async () => {
    const { deleteRawDatabases, listRawDatabases, readRawBackup } = await import("./rawIndexedDb");
    expect(await listRawDatabases()).not.toEqual([]);
    vi.spyOn(indexedDB, "deleteDatabase").mockImplementation(() => {
      // Another tab holds the database open, so the request waits.
      const request = {} as IDBOpenDBRequest;
      queueMicrotask(() => request.onblocked?.({} as IDBVersionChangeEvent));
      return request;
    });

    await deleteRawDatabases();

    const { databases } = await readRawBackup();
    expect(Object.values(databases).flatMap((stores) => Object.values(stores).flat())).toEqual([]);
    vi.restoreAllMocks();
    const app = await loadApp();
    expect(await (await app.getDb()).teams.count().exec()).toBe(0);
  });
});
