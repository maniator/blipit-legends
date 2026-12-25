/**
 * A season gives the same games however it is played: one advance at a time, two at once, after
 * leaving the page and coming back, or with a second tab open.
 */
import "fake-indexeddb/auto";

import { FINAL_FORMAT } from "@blipit/league";
import {
  GameHistoryStore,
  NEW_ENGINE_HISTORY_VERSION,
} from "@feat/careerStats/storage/gameHistoryStore";
import { teamsV1CollectionConfig } from "@feat/customTeams/storage/schemaV1";
import * as mockedEngine from "@feat/gameplay/engineAdapter";
import type { HeadlessGameOptions } from "@feat/gameplay/sim/headless";
import { runHeadlessGame } from "@feat/league/sim/runHeadlessGame";
import { completeSeasonIfFinished } from "@feat/league/utils/completeSeason";
import { patchStored, withSeasonLock, withSeasonLockIfFree } from "@feat/league/utils/seasonLock";
import { applySeasonGameResult } from "@feat/leagues/utils/applySeasonGameResult";
import { commitSeasonGameStats } from "@feat/leagues/utils/commitSeasonGameStats";
import { loadSeasonTeamRoster } from "@feat/leagues/utils/loadSeasonTeamRoster";
import { starterChoices } from "@feat/leagues/utils/starterChoices";
import {
  createRxDatabase,
  overwritable,
  type RxCollection,
  type RxCollectionCreator,
  type RxDatabase,
} from "rxdb";
import { getRxStorageDexie } from "rxdb/plugins/storage-dexie";
import { getRxStorageMemory } from "rxdb/plugins/storage-memory";
import { filter, firstValueFrom } from "rxjs";
import { afterEach, describe, expect, it, vi } from "vitest";

import { type BallgameDb, getDb } from "@storage/db";
import { createTestDb } from "@test/helpers/db";
import { makeGameSummary } from "@test/helpers/league";

import { makeLeagueStore } from "./leagueStore";
import type { SeasonTeamRecord } from "./types";

vi.mock("@storage/db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@storage/db")>()),
  getDb: vi.fn(),
}));

/** Counted instead of random, so that the same season can draw the same playoffs again. */
const seeds = vi.hoisted(() => ({ drawn: 0 }));
vi.mock("@storage/generateId", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@storage/generateId")>()),
  generateGameSeed: () => (1000 + ++seeds.drawn).toString(36),
}));

/** `seasonOverlap.realGames.test.ts` runs these tests with games that are really played. */
const isReallyPlayed = () => process.env.REAL_GAMES === "1";

// This is about who plays which game when, so the games are made up.
vi.mock("@feat/gameplay/engineAdapter", async (importActual) => {
  const actual = await importActual<typeof import("@feat/gameplay/engineAdapter")>();
  return {
    ...actual,
    runNewEngineGameSim: vi.fn(async (options: HeadlessGameOptions) =>
      process.env.REAL_GAMES === "1"
        ? actual.runNewEngineGameSim(options)
        : (await import("../../../test/safetyNet/madeUpGame")).playMadeUpGame(options),
    ),
  };
});

type PitcherRow = NonNullable<Parameters<typeof commitSeasonGameStats>[3]>[number];

const COLLECTIONS = ["seasons", "seasonTeams", "seasonGames", "seasonPlayerState"] as const;

type Copy = Record<(typeof COLLECTIONS)[number], unknown[]>;

const store = makeLeagueStore(() => getDb());
let open: BallgameDb[] = [];

const switchTo = (db: BallgameDb) => vi.mocked(getDb).mockResolvedValue(db);

/** RxDB allows few collections at a time, so close the databases that are no longer needed. */
const closeAll = async () => {
  await Promise.all(open.map((db) => db.close()));
  open = [];
};

const memoryDb = async (): Promise<BallgameDb> => {
  const db = await createTestDb(getRxStorageMemory());
  open.push(db);
  switchTo(db);
  return db;
};

const copySeason = async (db: BallgameDb): Promise<Copy> => {
  const docs = await Promise.all(COLLECTIONS.map((name) => db[name].find().exec()));
  return Object.fromEntries(
    COLLECTIONS.map((name, i) => [name, docs[i].map((doc) => doc.toJSON())]),
  ) as Copy;
};

const pasteSeason = async (db: BallgameDb, copy: Copy) => {
  for (const name of COLLECTIONS) await db[name].bulkInsert(copy[name] as never[]);
};

const startSeason = () =>
  store.quickStart({
    masterSeed: "overlap",
    dhEnabled: true,
    autogenOptions: { count: 8, theme: "classic", parity: "balanced" },
  });

const readScores = async (db: BallgameDb) =>
  Object.fromEntries(
    (await db.seasonGames.find({ selector: { status: "completed" } }).exec()).map((game) => [
      game.id,
      [game.boxscore?.awayScore, game.boxscore?.homeScore],
    ]),
  );

const meta = (homeScore: number, awayScore: number) => ({
  playedAt: 1,
  seed: "x",
  rngState: homeScore,
  homeTeamId: "h",
  awayTeamId: "a",
  homeScore,
  awayScore,
  innings: 9,
});
const pitcher = (gameId: string, playerId: string) =>
  ({
    gameId,
    teamId: "h",
    opponentTeamId: "a",
    playerId,
  }) as unknown as PitcherRow;

afterEach(closeAll);

describe("overlapping advances in one tab", () => {
  it("play every game once, with the results of a season played one step at a time", async () => {
    const days = isReallyPlayed() ? 2 : 4;
    const calm = await memoryDb();
    const { id } = await startSeason();
    const start = await copySeason(calm);
    for (let day = 0; day < days; day++) await store.simulateNextDay(id);
    const expected = await readScores(calm);
    await closeAll();

    const busy = await memoryDb();
    await pasteSeason(busy, start);
    const played = await Promise.all(Array.from({ length: days }, () => store.simulateNextDay(id)));

    expect(played.map((day) => day.gamesSimulated)).toEqual(Array(days).fill(4));
    expect(await readScores(busy)).toEqual(expected);
    for (const run of await busy.completedGames.find().exec())
      expect(run.schemaVersion, "played by the new engine").toBe(NEW_ENGINE_HISTORY_VERSION);
    const wins = (await busy.seasonTeams.find().exec()).reduce((sum, team) => sum + team.wins, 0);
    expect(wins).toBeLessThanOrEqual(days * 4);
  });

  it("stops simulating a day once the season is abandoned", async () => {
    const db = await memoryDb();
    const { id } = await startSeason();
    const season = await db.seasons.findOne(id).exec();
    const firstResult = firstValueFrom(
      db.seasonGames.$.pipe(filter(({ documentData }) => documentData.status === "completed")),
    );
    const running = store.simulateNextDay(id);
    await firstResult;
    await patchStored(season!, { status: "abandoned" });

    expect((await running).gamesSimulated).toBeLessThan(4);
    expect((await db.seasons.findOne(id).exec())!.status).toBe("abandoned");
  });
});

describe("playing ahead", () => {
  /** Everything a season keeps, without the moments it was saved at. */
  const readSeason = async (db: BallgameDb) => {
    const copy = await copySeason(db);
    return JSON.stringify(copy, (key, value) =>
      ["createdAt", "completedAt"].includes(key) ? undefined : value,
    );
  };

  /** The whole season, or its first three days when the games are really played. */
  const toPlay = () => (isReallyPlayed() ? { days: 3 } : {});
  const daysToPlay = () => toPlay().days ?? 14;

  /** The same season in a new database for each way of playing it. */
  const startTwice = async () => {
    const first = await memoryDb();
    const { id } = await startSeason();
    const start = await copySeason(first);
    const { drawn } = seeds;
    return {
      id,
      startAgain: async () => {
        await closeAll();
        const db = await memoryDb();
        await pasteSeason(db, start);
        seeds.drawn = drawn;
        return db;
      },
    };
  };

  it("gives the same season as playing a day at a time", async () => {
    const { id, startAgain } = await startTwice();
    const daily = await startAgain();
    for (let day = 0; day < daysToPlay(); day++) await store.simulateNextDay(id);
    const expected = await readSeason(daily);

    const atOnce = await startAgain();
    const progress: unknown[] = [];
    const onProgress = (p: unknown) => progress.push(p);
    const result = await store.playAhead({ seasonId: id, ...toPlay(), onProgress });

    const total = daysToPlay() * 4;
    expect(result).toEqual({ gamesSimulated: total });
    expect(await readSeason(atOnce)).toBe(expected);
    expect(progress[0]).toEqual({ played: 0, total });
    expect(progress.at(-1)).toEqual({ played: total, total });
    if (daysToPlay() < 14) return;
    // It stops before the final, which the player opens.
    expect(await atOnce.seasonGames.find({ selector: { gameDay: 14 } }).exec()).toHaveLength(1);
    // Asking again plays nothing more.
    expect(await store.playAhead({ seasonId: id })).toEqual({ gamesSimulated: 0 });
  });

  // GitHub's slow machines need over a minute for it on the new engine.
  it("stops after the game being played, and goes on from there with the same results", async () => {
    // A week, or on the new engine the days that `toPlay` gives it.
    const days = Math.min(7, daysToPlay());
    const { id, startAgain } = await startTwice();
    const whole = await startAgain();
    await store.playAhead({ seasonId: id, days });
    const expected = await readSeason(whole);
    expect((await whole.seasons.findOne(id).exec())!.currentGameDay).toBe(days);

    const stopped = await startAgain();
    const stop = new AbortController();
    const { gamesSimulated } = await store.playAhead({
      seasonId: id,
      days,
      signal: stop.signal,
      onProgress: ({ played }) => played === 6 && stop.abort(),
    });
    expect(gamesSimulated).toBe(6);
    // Settled, although the day was cut short.
    const teams = await stopped.seasonTeams.find().exec();
    expect(teams.reduce((sum, { wins, losses, ties }) => sum + wins + losses + ties, 0)).toBe(12);
    expect((await stopped.seasons.findOne(id).exec())!.currentGameDay).toBe(1);

    // The rest of the day it was stopped on counts as the first one.
    await store.playAhead({ seasonId: id, days: days - 1 });
    expect(await readSeason(stopped)).toBe(expected);
  }, 180_000);

  it("ends quietly when the season is abandoned meanwhile", async () => {
    const db = await memoryDb();
    const { id } = await startSeason();
    const season = (await db.seasons.findOne(id).exec())!;

    let abandoning: Promise<unknown> | null = null;
    const { gamesSimulated } = await store.playAhead({
      seasonId: id,
      onProgress: ({ played }) => {
        if (played === 5) abandoning = patchStored(season, { status: "abandoned" });
      },
    });
    await abandoning;

    expect(gamesSimulated).toBeLessThan(8);
    expect((await db.seasons.findOne(id).exec())!.status).toBe("abandoned");
  });

  it.each([
    [
      "to the end",
      // The first day has been played.
      (seasonId: string) => store.playAhead({ seasonId, days: daysToPlay() - 1 }),
    ],
    [
      "one day at a time",
      async (seasonId: string) => {
        // The first day has been played.
        for (let day = 1; day < daysToPlay(); day++) await store.simulateNextDay(seasonId);
      },
    ],
  ])(
    "has the same results when saving fails after a day and it is tried again %s",
    async (_, playOn) => {
      const { id, startAgain } = await startTwice();
      const calm = await startAgain();
      await store.playAhead({ seasonId: id, ...toPlay() });
      const expected = await readSeason(calm);

      const db = await startAgain();
      vi.spyOn(db.seasonPlayerState.storageInstance, "bulkWrite").mockRejectedValueOnce(
        new Error("disk full"),
      );
      await expect(store.playAhead({ seasonId: id })).rejects.toThrow("disk full");
      expect(Object.keys(await readScores(db))).toHaveLength(4);

      await playOn(id);
      expect(await readSeason(db)).toBe(expected);
    },
    60_000,
  );

  it("gives up when no game can be played", async () => {
    const db = await memoryDb();
    const { id } = await startSeason();
    await db.seasonTeams.find().remove();

    await expect(store.playAhead({ seasonId: id })).rejects.toThrow(/could not be played/);
  });
});

describe("a season that is abandoned while one of its games is watched", () => {
  it("does not get the result of that game, nor do the career stats", async () => {
    const db = await memoryDb();
    const { id } = await startSeason();
    const { id: gameId } = (await db.seasonGames.findOne({ selector: { gameDay: 0 } }).exec())!;
    await patchStored((await db.seasons.findOne(id).exec())!, { status: "abandoned" });

    await applySeasonGameResult(db, gameId, makeGameSummary({ awayScore: 7, homeScore: 0 }));

    await commitSeasonGameStats(gameId, meta(0, 7), [], [pitcher(gameId, "late")]);

    expect(await readScores(db)).toEqual({});
    expect(await db.completedGames.find().exec()).toEqual([]);
    expect((await db.seasons.findOne(id).exec())!.status).toBe("abandoned");
  });

  it("loses the career stats that were stored just before", async () => {
    const db = await memoryDb();
    const { id } = await startSeason();
    const { id: gameId } = (await db.seasonGames.findOne({ selector: { gameDay: 0 } }).exec())!;
    await commitSeasonGameStats(gameId, meta(0, 7), [], [pitcher(gameId, "late")]);
    await patchStored((await db.seasons.findOne(id).exec())!, { status: "abandoned" });

    await applySeasonGameResult(db, gameId, makeGameSummary({ awayScore: 7, homeScore: 0 }));

    expect(await db.completedGames.find().exec()).toEqual([]);
    expect(await db.pitcherGameStats.find().exec()).toEqual([]);
  });
});

describe("a season that an older version ended with games still unplayed", () => {
  it("doesn't take away the career stats of a game that is watched there", async () => {
    const db = await memoryDb();
    const { id } = await startSeason();
    const { id: gameId } = (await db.seasonGames.findOne({ selector: { gameDay: 0 } }).exec())!;
    await patchStored((await db.seasons.findOne(id).exec())!, { status: "complete" });
    await commitSeasonGameStats(gameId, meta(0, 7), [], [pitcher(gameId, "late")]);

    await applySeasonGameResult(db, gameId, makeGameSummary({ awayScore: 7, homeScore: 0 }));

    expect(await db.completedGames.find().exec()).toHaveLength(1);
    expect(await db.pitcherGameStats.find().exec()).toHaveLength(1);
  });
});

describe("a game that another tab finishes at the same moment", () => {
  it("keeps the first final result", async () => {
    const db = await memoryDb();
    await startSeason();
    const game = (await db.seasonGames.findOne({ selector: { gameDay: 0 } }).exec())!;
    const storage = db.seasonGames.storageInstance;
    const write = storage.bulkWrite.bind(storage);
    vi.spyOn(storage, "bulkWrite").mockImplementationOnce(async (...args) => {
      await patchStored(game, { status: "completed", boxscore: { homeScore: 9, awayScore: 0 } });
      return write(...args);
    });

    await applySeasonGameResult(db, game.id, makeGameSummary({ homeScore: 0, awayScore: 5 }));

    expect(await readScores(db)).toEqual({ [game.id]: [0, 9] });
  });
});

describe("a season that is abandoned while one of its games is skipped", () => {
  it("leaves neither a result nor career stats, and the game unplayed", async () => {
    const db = await memoryDb();
    const { id } = await startSeason();
    const season = (await db.seasons.findOne(id).exec())!;
    const { id: gameId } = (await db.seasonGames.findOne({ selector: { gameDay: 0 } }).exec())!;
    const running = runHeadlessGame({ seasonGameId: gameId, claimToken: "t" });
    await patchStored(season, { status: "abandoned" });

    expect(await running).toEqual({ status: "season_over" });
    expect(await db.completedGames.find().exec()).toEqual([]);
    expect((await db.seasonGames.findOne(gameId).exec())!.status).toBe("scheduled");
  });
});

describe("a season that is abandoned while the stats of a skipped game are stored", () => {
  afterEach(() => vi.restoreAllMocks());

  it("keeps none of them", async () => {
    const db = await memoryDb();
    const { id } = await startSeason();
    const season = (await db.seasons.findOne(id).exec())!;
    const { id: gameId } = (await db.seasonGames.findOne({ selector: { gameDay: 0 } }).exec())!;
    const store = GameHistoryStore.replaceCompletedGame;
    vi.spyOn(GameHistoryStore, "replaceCompletedGame").mockImplementation(async (...args) => {
      await store(...args);
      await patchStored(season, { status: "abandoned" });
    });

    const outcome = await runHeadlessGame({ seasonGameId: gameId, claimToken: "t" });

    expect(outcome).toEqual({ status: "season_over" });
    expect(await db.completedGames.find().exec()).toEqual([]);
    expect(await db.batterGameStats.find().exec()).toEqual([]);
    expect(await db.pitcherGameStats.find().exec()).toEqual([]);
    expect(await db.seasonGames.findOne(gameId).exec()).toMatchObject({
      status: "scheduled",
      claimedBy: null,
    });
  });
});

describe("writing to a season", () => {
  const failOnce = (db: BallgameDb, error: Error) =>
    vi.spyOn(db.seasonGames.storageInstance, "bulkWrite").mockRejectedValueOnce(error);

  it("works again after one write failed", async () => {
    const db = await memoryDb();
    const { id } = await startSeason();
    failOnce(db, new Error("disk full"));
    await expect(store.simulateNextDay(id)).rejects.toThrow("disk full");
    expect((await store.simulateNextDay(id)).gamesSimulated).toBe(4);
  });

  it("keeps the stats of a skipped game when one write failed", async () => {
    const db = await memoryDb();
    await startSeason();
    // Made-up games have no batting lines.
    const { runNewEngineGameSim } = await vi.importActual<
      typeof import("@feat/gameplay/engineAdapter")
    >("@feat/gameplay/engineAdapter");
    vi.mocked(mockedEngine.runNewEngineGameSim).mockImplementationOnce(runNewEngineGameSim);
    const { id: gameId } = (await db.seasonGames.findOne({ selector: { gameDay: 0 } }).exec())!;
    vi.spyOn(db.batterGameStats.storageInstance, "bulkWrite").mockRejectedValueOnce(
      new Error("disk full"),
    );
    await runHeadlessGame({ seasonGameId: gameId, claimToken: "t" });
    expect(await db.batterGameStats.find({ selector: { gameId } }).exec()).not.toHaveLength(0);
    expect(await db.pitcherGameStats.find({ selector: { gameId } }).exec()).not.toHaveLength(0);
  });
});

describe("the season lock", () => {
  it("runs one task at a time, also after one that failed", async () => {
    const events: string[] = [];
    const task = (name: string) => async () => {
      events.push(`${name} starts`);
      await Promise.resolve();
      events.push(`${name} ends`);
      if (name === "a") throw new Error("a failed");
    };
    const results = await Promise.allSettled([
      withSeasonLock(task("a")),
      withSeasonLock(task("b")),
    ]);
    expect(results.map(({ status }) => status)).toEqual(["rejected", "fulfilled"]);
    expect(events).toEqual(["a starts", "a ends", "b starts", "b ends"]);
  });

  it("lets a page load go on without waiting for games that are being played", async () => {
    let finish = () => {};
    const playing = withSeasonLock(() => new Promise<void>((resolve) => (finish = resolve)));
    const cleanUp = vi.fn(async () => {});
    await withSeasonLockIfFree(cleanUp);
    expect(cleanUp).not.toHaveBeenCalled();

    finish();
    await playing;
    await withSeasonLockIfFree(cleanUp);
    expect(cleanUp).toHaveBeenCalledOnce();
  });
});

describe("the season lock with other tabs", () => {
  const stubLocks = (request: (...args: unknown[]) => unknown) =>
    vi.stubGlobal("navigator", { ...navigator, locks: { request } });

  afterEach(() => vi.unstubAllGlobals());

  it("waits for the browser's lock before it plays", async () => {
    const request = vi.fn((_name, task) => (task as () => unknown)());
    stubLocks(request);
    expect(await withSeasonLock(async () => "played")).toBe("played");
    expect(request).toHaveBeenCalledOnce();
  });

  it("lets a page load go on while another tab plays", async () => {
    stubLocks((_name, options, task) => {
      expect(options).toEqual({ ifAvailable: true });
      return (task as (lock: null) => unknown)(null);
    });
    const cleanUp = vi.fn(async () => {});
    await withSeasonLockIfFree(cleanUp);
    expect(cleanUp).not.toHaveBeenCalled();
  });
});

describe("career stats of a season game that was played twice", () => {
  it("come from the run that counts for the season, and only from it", async () => {
    const db = await memoryDb();
    const { id } = await startSeason();
    const game = (await db.seasonGames.findOne({ selector: { gameDay: 0 } }).exec())!;
    const savedStats = async () => ({
      header: (await db.completedGames.findOne(game.id).exec())!,
      pitchers: await db.pitcherGameStats.find({ selector: { gameId: game.id } }).exec(),
    });

    // Watched to the end, but the app closed before the season got the result.
    await commitSeasonGameStats(game.id, meta(50, 60), [], [pitcher(game.id, "ghost")]);
    expect((await savedStats()).header.homeScore).toBe(50);
    // Watched again, it went differently.
    await commitSeasonGameStats(game.id, meta(51, 60), [], [pitcher(game.id, "again")]);
    expect((await savedStats()).header.homeScore).toBe(51);
    expect((await savedStats()).pitchers.map((row) => row.playerId)).toEqual(["again"]);

    const outcome = await store.simulateGame(id, game.id);
    const { header, pitchers } = await savedStats();
    expect(outcome).toMatchObject({ homeScore: header.homeScore, awayScore: header.awayScore });
    expect(pitchers.length).toBeGreaterThan(1);
    expect(pitchers.map((row) => row.playerId)).not.toContain("again");

    // Another tab was still showing the game.
    await commitSeasonGameStats(game.id, meta(70, 80), [], [pitcher(game.id, "ghost")]);
    expect((await savedStats()).header.homeScore).toBe(header.homeScore);
    expect((await savedStats()).pitchers).toHaveLength(pitchers.length);
  });
});

describe("a tab that is behind another one", () => {
  /** Two databases on the same IndexedDB, as two tabs have: neither hears of the other's writes. */
  const openTab = async (
    schemas: Parameters<RxDatabase["addCollections"]>[0],
    name = "overlap-tabs",
  ) => {
    const isDevMode = overwritable.isDevMode;
    // RxDB only allows a second instance in one page in dev mode.
    overwritable.isDevMode = () => true;
    try {
      const db = await createRxDatabase({
        name,
        storage: getRxStorageDexie(),
        multiInstance: false,
        ignoreDuplicate: true,
      });
      await db.addCollections(schemas);
      open.push(db as unknown as BallgameDb);
      return db as unknown as BallgameDb;
    } finally {
      overwritable.isDevMode = isDevMode;
    }
  };

  const schemasOf = <Name extends keyof BallgameDb & string>(
    source: BallgameDb,
    names: readonly Name[],
  ) =>
    Object.fromEntries(
      names.map((name) => {
        const { schema, migrationStrategies } = source[name] as RxCollection;
        return [name, { schema: schema.jsonSchema, migrationStrategies }];
      }),
    ) as Record<Name, RxCollectionCreator>;

  /** Closes the season's database and opens it in two tabs, which both have the season on screen. */
  const openInTwoTabs = async (source: BallgameDb) => {
    const start = await copySeason(source);
    const schemas = schemasOf(source, COLLECTIONS);
    await closeAll();
    const front = await openTab(schemas);
    const behind = await openTab(schemas);
    // The tests share one database.
    for (const name of COLLECTIONS) await front[name].find().remove();
    await pasteSeason(front, start);
    await copySeason(behind);
    return { front, behind, schemas };
  };

  it("doesn't replace results that are already final", async () => {
    const source = await memoryDb();
    const { id } = await startSeason();
    const { front, behind, schemas } = await openInTwoTabs(source);
    const [{ id: gameId }] = await behind.seasonGames
      .find({ selector: { gameDay: 0 }, sort: [{ id: "asc" }] })
      .exec();

    switchTo(front);
    await store.simulateNextDay(id);
    const before = await readScores(front);
    expect(Object.keys(before)).toHaveLength(4);

    switchTo(behind);
    await expect(store.simulateNextDay(id)).rejects.toThrow(/another tab/);
    await expect(store.simulateGame(id, gameId)).rejects.toThrow(/another tab/);
    // A game that was being watched there ends later than the same game in the other tab.
    await applySeasonGameResult(behind, gameId, makeGameSummary({ awayScore: 77, homeScore: 0 }));

    // The season can still be abandoned there, although that tab has never seen the other's writes.
    await patchStored((await behind.seasons.findOne(id).exec())!, { name: "Renamed there" });

    await closeAll();
    const reloaded = await openTab(schemas);
    expect(await readScores(reloaded)).toEqual(before);
    expect(await reloaded.seasons.findOne(id).exec()).toMatchObject({
      name: "Renamed there",
      currentGameDay: 1,
    });
    switchTo(reloaded);
    expect((await store.simulateNextDay(id)).gamesSimulated).toBe(4);
  });

  it("knows which starters pitched in the other tab", async () => {
    const source = await memoryDb();
    const { id } = await startSeason();
    const { front, behind } = await openInTwoTabs(source);
    const [team] = await behind.seasonTeams.find().exec();
    const seasonTeam = team.toJSON() as unknown as SeasonTeamRecord;
    const tiredStarters = async () => {
      const roster = (await loadSeasonTeamRoster(behind, seasonTeam))!;
      const starters = await starterChoices(behind, seasonTeam.id, roster, 1);
      return starters.filter(({ isRested }) => !isRested).length;
    };
    expect(await tiredStarters()).toBe(0);

    switchTo(front);
    await store.simulateNextDay(id);
    expect(await tiredStarters()).toBe(1);
  });

  it("doesn't start a season with a team another tab has deleted", async () => {
    const teams = teamsV1CollectionConfig as RxCollectionCreator;
    const { seasons, players } = schemasOf(await memoryDb(), ["seasons", "players"]);
    await closeAll();
    const front = await openTab({ teams, seasons, players }, "deleted-team");
    const behind = await openTab({ teams, seasons, players }, "deleted-team");
    await front.teams.insert({
      id: "ct_1",
      name: "Owls",
      nameLowercase: "owls",
      schemaVersion: 1,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
      metadata: {},
    });
    expect(await behind.teams.find().exec()).toHaveLength(1);
    await front.teams.findOne("ct_1").remove();
    // This is why the store has to read from the disk.
    expect((await behind.teams.findByIds(["ct_1"]).exec()).size).toBe(1);

    switchTo(behind);
    await expect(
      store.createSeason({
        name: "Spring",
        masterSeed: "overlap",
        preset: "mini",
        seasonLength: "sprint",
        leagues: [{ id: "lg", name: "League", teamIds: ["ct_1"], dhEnabled: true }],
        userCustomTeamId: null,
      }),
    ).rejects.toThrow("no longer exists");
  });

  it("plays the next season with teams and players as another tab left them", async () => {
    const source = await memoryDb();
    const { id } = await startSeason();
    const names = [...COLLECTIONS, "teams", "players"] as const;
    const copies = await Promise.all(names.map((name) => source[name].find().exec()));
    const rows = copies.map((docs) => docs.map((doc) => doc.toJSON()));
    const schemas = schemasOf(source, names);
    await closeAll();
    const front = await openTab(schemas, "next-season");
    const behind = await openTab(schemas, "next-season");
    for (const [i, name] of names.entries()) await front[name].bulkInsert(rows[i] as never[]);
    const finished = (await front.seasons.findOne(id).exec())!;
    await finished.patch({ status: "complete" });
    // The tab behind has everything on screen before the other one goes on.
    for (const name of names) await behind[name].find().exec();
    const player = (await front.players.findOne({ selector: { section: "lineup" } }).exec())!;
    await player.patch({ name: "Traded Name" });

    switchTo(front);
    const given = await store.playNextSeason(id);
    await patchStored((await front.seasons.findOne(given.id).exec())!, { status: "abandoned" });
    switchTo(behind);
    const again = await store.playNextSeason(id);

    const [team] = await behind.seasonTeams
      .find({ selector: { seasonId: again.id, customTeamId: player.teamId } })
      .exec();
    const { lineup } = team.rosterSnapshot as { lineup: { id: string; name: string }[] };
    expect(lineup.find((batter) => batter.id === player.id)?.name).toBe("Traded Name");
    expect(Object.keys(lineup[0]).filter((key) => key.startsWith("_"))).toEqual([]);
  });

  it.each([
    { playoffFormat: null, does: "crowns the right team" },
    { playoffFormat: FINAL_FORMAT, does: "puts the right team in the final" },
  ])(
    "$does when each tab plays one of the last two games",
    async ({ playoffFormat }) => {
      const source = await memoryDb();
      const { id } = await startSeason();
      await source.seasons.findOne(id).patch({ playoffFormat });
      const games = await source.seasonGames.find({ sort: [{ gameDay: "asc" }] }).exec();
      const [first, second] = games.slice(-2).sort((a, b) => b.id.localeCompare(a.id));
      for (const game of games.slice(0, -2)) {
        await game.patch({ status: "completed", boxscore: { homeScore: 1, awayScore: 1 } });
      }
      const { front, behind, schemas } = await openInTwoTabs(source);
      // What starting a game reads.
      await behind.seasonGames.find({ selector: { seasonId: id } }).exec();

      await applySeasonGameResult(front, first.id, makeGameSummary({ homeScore: 9, awayScore: 0 }));
      await applySeasonGameResult(
        behind,
        second.id,
        makeGameSummary({ homeScore: 1, awayScore: 0 }),
      );

      await closeAll();
      const reloaded = await openTab(schemas);
      const season = await reloaded.seasons.findOne(id).exec();
      if (playoffFormat === null) {
        expect(season).toMatchObject({
          status: "complete",
          championTeamId: first.homeSeasonTeamId,
        });
        return;
      }
      expect(season?.status).toBe("active");
      const final = await reloaded.seasonGames.find({ selector: { status: "scheduled" } }).exec();
      expect(final.map((game) => game.id).sort()).toEqual([`${id}:final:1`, `${id}:final:2`]);
      const opener = final.find((game) => game.id === `${id}:final:1`);
      expect(opener?.homeSeasonTeamId).toBe(first.homeSeasonTeamId);
    },
    60_000,
  );
});

describe("a season that is abandoned at the moment it finishes", () => {
  it("stays abandoned and gets no champion", async () => {
    const db = await memoryDb();
    const { id } = await startSeason();
    await db.seasons.findOne(id).patch({ playoffFormat: null });
    for (const game of await db.seasonGames.find().exec()) {
      await game.patch({ status: "completed", boxscore: { homeScore: 1, awayScore: 0 } });
    }
    const season = (await db.seasons.findOne(id).exec())!;
    // The other tab writes after the season was read and before the champion is written.
    const storage = db.seasons.storageInstance;
    const write = storage.bulkWrite.bind(storage);
    vi.spyOn(storage, "bulkWrite").mockImplementationOnce(async (...args) => {
      await patchStored(season, { status: "abandoned" });
      return write(...args);
    });

    await completeSeasonIfFinished(db, id);

    const { status, championTeamId } = (await db.seasons.findOne(id).exec())!;
    expect(status).toBe("abandoned");
    expect(championTeamId ?? null).toBeNull();
  });
});

describe("a season from before rosters were locked", () => {
  it("goes on when one of its teams was deleted: that team loses 9-0", async () => {
    const db = await memoryDb();
    const { id } = await startSeason();
    const game = (await db.seasonGames.findOne({ selector: { gameDay: 0 } }).exec())!;
    const team = (await db.seasonTeams.findOne(game.homeSeasonTeamId).exec())!;
    await team.patch({ rosterSnapshot: { name: "Old" } });
    await db.teams.find({ selector: { id: team.customTeamId } }).remove();

    expect(await runHeadlessGame({ seasonGameId: game.id, claimToken: "t" })).toMatchObject({
      status: "completed",
      homeScore: 0,
      awayScore: 9,
    });
    expect((await store.simulateNextDay(id)).gamesSimulated).toBe(3);
    expect((await db.seasons.findOne(id).exec())!.currentGameDay).toBe(1);

    // A forfeit doesn't count either once the season was abandoned.
    const selector = {
      status: "scheduled" as const,
      $or: [{ homeSeasonTeamId: team.id }, { awaySeasonTeamId: team.id }],
    };
    const next = (await db.seasonGames.findOne({ selector }).exec())!;
    await patchStored((await db.seasons.findOne(id).exec())!, { status: "abandoned" });
    expect(await runHeadlessGame({ seasonGameId: next.id, claimToken: "t" })).toEqual({
      status: "season_over",
    });
  });
});
