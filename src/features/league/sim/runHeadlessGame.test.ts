/**
 * Integration tests for runHeadlessGame (claim, play, record).
 * Uses in-memory RxDB for isolation.
 */
import "fake-indexeddb/auto";

import { FINAL_FORMAT, finalSeriesOf, playoffGamesToAdd } from "@blipit/league";
import { NEW_ENGINE_HISTORY_VERSION } from "@feat/careerStats/storage/gameHistoryStore";
import { seasonGamesCollectionConfig } from "@feat/league/storage/seasonGamesSchema";
import { seasonPlayerStateCollectionConfig } from "@feat/league/storage/seasonPlayerStateSchema";
import { seasonsCollectionConfig } from "@feat/league/storage/seasonsSchema";
import { seasonTeamsCollectionConfig } from "@feat/league/storage/seasonTeamsSchema";
import { deriveScheduledGameSeed } from "@feat/league/utils/deriveScheduledGameSeed";
import { createRxDatabase } from "rxdb";
import { getRxStorageMemory } from "rxdb/plugins/storage-memory";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { makeRosterSnapshot } from "@test/helpers/league";

import { runHeadlessGame } from "./runHeadlessGame";

vi.mock("@storage/db", () => ({ getDb: vi.fn() }));

// Mock GameHistoryStore so runHeadlessGame's stats commit does not
// attempt to open the completedGames collection (not present in makeTestDb).
vi.mock("@feat/careerStats/storage/gameHistoryStore", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@feat/careerStats/storage/gameHistoryStore")>()),
  GameHistoryStore: {
    replaceCompletedGame: vi.fn().mockResolvedValue(undefined),
  },
}));

// We test the core claim → sim → write flow by injecting a minimal test DB.
// runHeadlessGame() uses getDb() which opens IndexedDB; to avoid that we
// test the logic directly with an inline function that accepts a db param.
// See advanceToUserGame.test.ts for the full batch flow test.

const makeName = () => `test_headless_${Math.random().toString(36).slice(2, 10)}`;

async function makeTestDb() {
  const db = await createRxDatabase({
    name: makeName(),
    storage: getRxStorageMemory(),
    multiInstance: false,
  });
  await db.addCollections({
    seasons: seasonsCollectionConfig,
    seasonTeams: seasonTeamsCollectionConfig,
    seasonGames: seasonGamesCollectionConfig,
    seasonPlayerState: seasonPlayerStateCollectionConfig,
  });
  return db;
}

type TestDb = Awaited<ReturnType<typeof makeTestDb>>;
let db: TestDb;

const SEASON_ID = "s_test_season01";
const HOME_ST_ID = "st_home01";
const AWAY_ST_ID = "st_away01";
const GAME_ID = "sg_testgame001";

const ROSTER_SNAP = {
  pitchers: [
    { id: "p_sp_home", pitchingRole: "SP" },
    { id: "p_rp_home", pitchingRole: "RP" },
  ],
};

beforeEach(async () => {
  db = await makeTestDb();

  await db.seasons.insert({
    id: SEASON_ID,
    name: "Test Season",
    status: "active",
    createdAt: Date.now(),
    preset: "mini",
    seasonLength: "sprint",
    masterSeed: "test_master_seed",
    leagues: [
      { id: "lg_1", name: "Test League", teamIds: ["ct_home", "ct_away"], dhEnabled: false },
    ],
    currentGameDay: 0,
    rulesetVersion: 1,
  });

  await db.seasonTeams.bulkInsert([
    {
      id: HOME_ST_ID,
      seasonId: SEASON_ID,
      leagueId: "lg_1",
      customTeamId: "ct_home",
      rosterSnapshot: ROSTER_SNAP,
      wins: 0,
      losses: 0,
      ties: 0,
      runDifferential: 0,
    },
    {
      id: AWAY_ST_ID,
      seasonId: SEASON_ID,
      leagueId: "lg_1",
      customTeamId: "ct_away",
      rosterSnapshot: { pitchers: [{ id: "p_sp_away", pitchingRole: "SP" }] },
      wins: 0,
      losses: 0,
      ties: 0,
      runDifferential: 0,
    },
  ]);

  await db.seasonGames.insert({
    id: GAME_ID,
    seasonId: SEASON_ID,
    gameDay: 0,
    homeSeasonTeamId: HOME_ST_ID,
    awaySeasonTeamId: AWAY_ST_ID,
    seriesId: "ser_1",
    status: "scheduled",
    boxscore: null,
    derivedSeed: deriveScheduledGameSeed({
      seasonId: SEASON_ID,
      seasonRoundIdx: 0,
      gameInSeriesIdx: 0,
      homeCustomTeamId: HOME_ST_ID,
      awayCustomTeamId: AWAY_ST_ID,
    }),
    completedAt: null,
    claimedBy: null,
  });

  await db.seasonPlayerState.bulkInsert([
    {
      id: `${SEASON_ID}:${HOME_ST_ID}:p_sp_home`,
      seasonId: SEASON_ID,
      seasonTeamId: HOME_ST_ID,
      playerId: "p_sp_home",
      pitcherDaysRest: 4,
      pitcherAvailability: 1.0,
      pitcherStartsThisSeason: 0,
    },
    {
      id: `${SEASON_ID}:${HOME_ST_ID}:p_rp_home`,
      seasonId: SEASON_ID,
      seasonTeamId: HOME_ST_ID,
      playerId: "p_rp_home",
      pitcherDaysRest: 2,
      pitcherAvailability: 0.95,
      pitcherStartsThisSeason: 0,
    },
    {
      id: `${SEASON_ID}:${AWAY_ST_ID}:p_sp_away`,
      seasonId: SEASON_ID,
      seasonTeamId: AWAY_ST_ID,
      playerId: "p_sp_away",
      pitcherDaysRest: 4,
      pitcherAvailability: 1.0,
      pitcherStartsThisSeason: 0,
    },
  ]);
});

afterEach(async () => {
  localStorage.clear();
  vi.restoreAllMocks();
  await db.close();
});

describe("deriveScheduledGameSeed — DB integration", () => {
  it("produces a deterministic seed from season and schedule coordinates", () => {
    const input = {
      seasonId: SEASON_ID,
      seasonRoundIdx: 0,
      gameInSeriesIdx: 0,
      homeCustomTeamId: HOME_ST_ID,
      awayCustomTeamId: AWAY_ST_ID,
    };
    const s1 = deriveScheduledGameSeed(input);
    const s2 = deriveScheduledGameSeed(input);
    expect(s1).toBe(s2);
    expect(s1).toMatch(/^[0-9a-z]+$/);
  });
});

describe("SeasonGame claim flow", () => {
  it("transitions from scheduled to in_progress when claimed", async () => {
    const game = await db.seasonGames.findOne({ selector: { id: GAME_ID } }).exec();
    expect(game?.status).toBe("scheduled");

    await game?.patch({ status: "in_progress", claimedBy: "claim-token-abc" });

    const updated = await db.seasonGames.findOne({ selector: { id: GAME_ID } }).exec();
    expect(updated?.status).toBe("in_progress");
    expect(updated?.claimedBy).toBe("claim-token-abc");
  });

  it("transitions from in_progress to completed with boxscore", async () => {
    const game = await db.seasonGames.findOne({ selector: { id: GAME_ID } }).exec();
    await game?.patch({ status: "in_progress", claimedBy: "tok" });
    // Re-fetch after first patch — RxDB uses optimistic locking; stale refs throw CONFLICT.
    const gameV2 = await db.seasonGames.findOne({ selector: { id: GAME_ID } }).exec();
    await gameV2?.patch({
      status: "completed",
      boxscore: { homeScore: 4, awayScore: 2, stub: true },
      completedAt: Date.now(),
      claimedBy: null,
    });

    const done = await db.seasonGames.findOne({ selector: { id: GAME_ID } }).exec();
    expect(done?.status).toBe("completed");
    expect(done?.claimedBy).toBeNull();
    expect((done?.boxscore as Record<string, unknown>)?.homeScore).toBe(4);
  });

  it("PRNG is seeded from derivedSeed (same seed → same scores)", () => {
    // Verify that deriveScheduledGameSeed is deterministic.
    // The actual PRNG consumption in runHeadlessGameSim() is tested via
    // the snapshot test in deriveScheduledGameSeed.test.ts.
    const seed1 = deriveScheduledGameSeed({
      seasonId: SEASON_ID,
      seasonRoundIdx: 0,
      gameInSeriesIdx: 0,
      homeCustomTeamId: HOME_ST_ID,
      awayCustomTeamId: AWAY_ST_ID,
    });
    const seed2 = deriveScheduledGameSeed({
      seasonId: SEASON_ID,
      seasonRoundIdx: 0,
      gameInSeriesIdx: 0,
      homeCustomTeamId: HOME_ST_ID,
      awayCustomTeamId: AWAY_ST_ID,
    });
    expect(seed1).toBe(seed2);
  });
});

describe("seasonPlayerState fatigue after game", () => {
  it("SP who pitched gets daysRest=0 and reduced availability", async () => {
    // Simulate what runHeadlessGame does: patch the SP's state.
    const spState = await db.seasonPlayerState
      .findOne({ selector: { playerId: "p_sp_home" } })
      .exec();
    expect(spState?.pitcherAvailability).toBe(1.0);

    // Apply fatigue (mirrors what computePitcherFatigueUpdates returns for the starter).
    await spState?.patch({ pitcherDaysRest: 0, pitcherAvailability: 0.1 });

    const updated = await db.seasonPlayerState
      .findOne({ selector: { playerId: "p_sp_home" } })
      .exec();
    expect(updated?.pitcherDaysRest).toBe(0);
    expect(updated?.pitcherAvailability).toBeCloseTo(0.1);
  });
});

describe("runHeadlessGame — full flow", () => {
  it("returns { status: 'not_found' } when game does not exist", async () => {
    const { getDb } = await import("@storage/db");

    const testDb = await makeTestDb();
    vi.mocked(getDb).mockResolvedValue(testDb as any);

    const result = await runHeadlessGame({
      seasonGameId: "sg_nonexistent",
      claimToken: "tok_test",
    });

    expect(result.status).toBe("not_found");
    await testDb.close();
  });

  it("returns { status: 'already_complete' } when game is already completed", async () => {
    const { getDb } = await import("@storage/db");

    const testDb = await makeTestDb();
    vi.mocked(getDb).mockResolvedValue(testDb as any);

    // Insert a completed game.
    await testDb.seasonGames.insert({
      id: "sg_complete",
      seasonId: SEASON_ID,
      gameDay: 0,
      homeSeasonTeamId: HOME_ST_ID,
      awaySeasonTeamId: AWAY_ST_ID,
      seriesId: "ser_1",
      status: "completed",
      boxscore: { homeScore: 5, awayScore: 3 },
      derivedSeed: "abc123",
      completedAt: Date.now(),
      claimedBy: null,
    });

    const result = await runHeadlessGame({
      seasonGameId: "sg_complete",
      claimToken: "tok_test",
    });

    expect(result.status).toBe("already_complete");
    await testDb.close();
  });

  it("returns { status: 'already_claimed' } when game is in_progress", async () => {
    const { getDb } = await import("@storage/db");

    const testDb = await makeTestDb();
    vi.mocked(getDb).mockResolvedValue(testDb as any);

    // Insert an in_progress game.
    await testDb.seasonGames.insert({
      id: "sg_claimed",
      seasonId: SEASON_ID,
      gameDay: 0,
      homeSeasonTeamId: HOME_ST_ID,
      awaySeasonTeamId: AWAY_ST_ID,
      seriesId: "ser_1",
      status: "in_progress",
      boxscore: null,
      derivedSeed: "abc123",
      completedAt: null,
      claimedBy: "other_token",
    });

    const result = await runHeadlessGame({
      seasonGameId: "sg_claimed",
      claimToken: "tok_test",
    });

    expect(result.status).toBe("already_claimed");
    await testDb.close();
  });

  it("completes a scheduled game on the engine package", async () => {
    const { getDb } = await import("@storage/db");

    const testDb = await makeTestDb();
    vi.mocked(getDb).mockResolvedValue(testDb as any);

    // Insert season, teams, and a scheduled game.
    await testDb.seasons.insert({
      id: SEASON_ID,
      name: "Test Season",
      status: "active",
      createdAt: Date.now(),
      preset: "mini",
      seasonLength: "sprint",
      masterSeed: "testseed",
      leagues: [],
      tradeDeadlineGameDay: null,
      playoffFormat: null,
      featureFlags: {},
      currentGameDay: 0,
      championTeamId: null,
      rulesetVersion: 1,
      awards: [],
    });

    await testDb.seasonTeams.bulkInsert([
      {
        id: HOME_ST_ID,
        seasonId: SEASON_ID,
        leagueId: "l_1",
        customTeamId: "ct_home",
        rosterSnapshot: makeRosterSnapshot("home"),
        wins: 0,
        losses: 0,
        ties: 0,
        runDifferential: 0,
      },
      {
        id: AWAY_ST_ID,
        seasonId: SEASON_ID,
        leagueId: "l_1",
        customTeamId: "ct_away",
        rosterSnapshot: makeRosterSnapshot("away"),
        wins: 0,
        losses: 0,
        ties: 0,
        runDifferential: 0,
      },
    ]);

    const gameId = "sg_happy";
    await testDb.seasonGames.insert({
      id: gameId,
      seasonId: SEASON_ID,
      gameDay: 0,
      homeSeasonTeamId: HOME_ST_ID,
      awaySeasonTeamId: AWAY_ST_ID,
      seriesId: "ser_1",
      status: "scheduled",
      boxscore: null,
      derivedSeed: deriveScheduledGameSeed({
        seasonId: SEASON_ID,
        seasonRoundIdx: 0,
        gameInSeriesIdx: 0,
        homeCustomTeamId: HOME_ST_ID,
        awayCustomTeamId: AWAY_ST_ID,
      }),
      completedAt: null,
      claimedBy: null,
    });

    const result = await runHeadlessGame({
      seasonGameId: gameId,
      claimToken: "tok_happy",
    });

    expect(result.status).toBe("completed");

    // Verify the game is now completed.
    const updatedGame = await testDb.seasonGames.findOne(gameId).exec();
    expect(updatedGame?.status).toBe("completed");

    // GameHistoryStore.replaceCompletedGame called with customTeamIds.
    const { GameHistoryStore } = await import("@feat/careerStats/storage/gameHistoryStore");
    const [, stored] = vi.mocked(GameHistoryStore.replaceCompletedGame).mock.lastCall!;
    expect(stored.schemaVersion).toBe(NEW_ENGINE_HISTORY_VERSION);
    expect(GameHistoryStore.replaceCompletedGame).toHaveBeenCalledWith(
      gameId,
      expect.objectContaining({
        homeTeamId: "ct_home",
        awayTeamId: "ct_away",
      }),
      expect.arrayContaining([expect.objectContaining({ role: "batter" })]),
      expect.arrayContaining([expect.objectContaining({ teamId: "ct_home" })]),
    );

    await testDb.close();
  });

  it("releases the claim without recording an unattributed engine startup failure", async () => {
    const { getDb } = await import("@storage/db");
    const engineAdapter = await import("@feat/gameplay/engineAdapter");

    const testDb = await makeTestDb();
    vi.mocked(getDb).mockResolvedValue(testDb as any);
    const startFailed = vi.spyOn(engineAdapter, "runNewEngineGameSim").mockResolvedValueOnce(null);

    await testDb.seasons.insert({
      id: SEASON_ID,
      name: "Test Season",
      status: "active",
      createdAt: Date.now(),
      preset: "mini",
      seasonLength: "sprint",
      masterSeed: "testseed",
      leagues: [],
      tradeDeadlineGameDay: null,
      playoffFormat: null,
      featureFlags: {},
      currentGameDay: 0,
      championTeamId: null,
      rulesetVersion: 1,
      awards: [],
    });

    await testDb.seasonTeams.bulkInsert([
      {
        id: HOME_ST_ID,
        seasonId: SEASON_ID,
        leagueId: "l_1",
        customTeamId: "ct_home",
        rosterSnapshot: makeRosterSnapshot("home"),
        wins: 0,
        losses: 0,
        ties: 0,
        runDifferential: 0,
      },
      {
        id: AWAY_ST_ID,
        seasonId: SEASON_ID,
        leagueId: "l_1",
        customTeamId: "ct_away",
        rosterSnapshot: makeRosterSnapshot("away"),
        wins: 0,
        losses: 0,
        ties: 0,
        runDifferential: 0,
      },
    ]);

    const gameId = "sg_unplayable";
    await testDb.seasonGames.insert({
      id: gameId,
      seasonId: SEASON_ID,
      gameDay: 0,
      homeSeasonTeamId: HOME_ST_ID,
      awaySeasonTeamId: AWAY_ST_ID,
      seriesId: "ser_1",
      status: "scheduled",
      boxscore: null,
      derivedSeed: deriveScheduledGameSeed({
        seasonId: SEASON_ID,
        seasonRoundIdx: 0,
        gameInSeriesIdx: 0,
        homeCustomTeamId: HOME_ST_ID,
        awayCustomTeamId: AWAY_ST_ID,
      }),
      completedAt: null,
      claimedBy: null,
    });

    try {
      await expect(
        runHeadlessGame({ seasonGameId: gameId, claimToken: "tok_unplayable" }),
      ).rejects.toThrow("could not start a game with playable lineups");

      const updated = await testDb.seasonGames.findOne(gameId).exec();
      expect(updated?.status).toBe("scheduled");
      expect(updated?.boxscore).toBeNull();
      expect(updated?.claimedBy).toBeNull();
      expect(startFailed).toHaveBeenCalledOnce();
    } finally {
      startFailed.mockRestore();
      await testDb.close();
    }
  });

  it.each(["home", "away"] as const)(
    "attributes a %s startup forfeit from normalized lineups",
    async (unplayable) => {
      const { getDb } = await import("@storage/db");
      const engineAdapter = await import("@feat/gameplay/engineAdapter");

      const testDb = await makeTestDb();
      vi.mocked(getDb).mockResolvedValue(testDb as any);
      const startFailed = vi
        .spyOn(engineAdapter, "runNewEngineGameSim")
        .mockResolvedValueOnce(null);

      const playable = makeRosterSnapshot("playable_norm");
      const benchFill = playable.lineup[8];
      playable.lineup = playable.lineup.slice(0, 8);
      playable.bench = [benchFill];

      const invalid = makeRosterSnapshot("invalid_norm");
      const duplicate = invalid.lineup[0];
      invalid.lineup = [...invalid.lineup.slice(0, 8), { ...duplicate }];
      invalid.bench = [];
      const home = unplayable === "home" ? invalid : playable;
      const away = unplayable === "away" ? invalid : playable;

      await testDb.seasons.insert({
        id: SEASON_ID,
        name: "Test Season",
        status: "active",
        createdAt: Date.now(),
        preset: "mini",
        seasonLength: "sprint",
        masterSeed: "testseed",
        leagues: [],
        tradeDeadlineGameDay: null,
        playoffFormat: null,
        featureFlags: {},
        currentGameDay: 0,
        championTeamId: null,
        rulesetVersion: 1,
        awards: [],
      });

      await testDb.seasonTeams.bulkInsert([
        {
          id: HOME_ST_ID,
          seasonId: SEASON_ID,
          leagueId: "l_1",
          customTeamId: "ct_home",
          rosterSnapshot: home,
          wins: 0,
          losses: 0,
          ties: 0,
          runDifferential: 0,
        },
        {
          id: AWAY_ST_ID,
          seasonId: SEASON_ID,
          leagueId: "l_1",
          customTeamId: "ct_away",
          rosterSnapshot: away,
          wins: 0,
          losses: 0,
          ties: 0,
          runDifferential: 0,
        },
      ]);

      const gameId = "sg_unplayable_normalized";
      await testDb.seasonGames.insert({
        id: gameId,
        seasonId: SEASON_ID,
        gameDay: 0,
        homeSeasonTeamId: HOME_ST_ID,
        awaySeasonTeamId: AWAY_ST_ID,
        seriesId: "ser_1",
        status: "scheduled",
        boxscore: null,
        derivedSeed: deriveScheduledGameSeed({
          seasonId: SEASON_ID,
          seasonRoundIdx: 0,
          gameInSeriesIdx: 0,
          homeCustomTeamId: HOME_ST_ID,
          awayCustomTeamId: AWAY_ST_ID,
        }),
        completedAt: null,
        claimedBy: null,
      });

      try {
        const result = await runHeadlessGame({ seasonGameId: gameId, claimToken: "tok_norm" });
        expect(result).toEqual({
          status: "completed",
          homeScore: unplayable === "home" ? 0 : 9,
          awayScore: unplayable === "away" ? 0 : 9,
        });
        expect((await testDb.seasonGames.findOne(gameId).exec())?.boxscore).toMatchObject({
          engineFailure: "unplayable-roster",
        });
        const homeTeam = await testDb.seasonTeams.findOne(HOME_ST_ID).exec();
        const awayTeam = await testDb.seasonTeams.findOne(AWAY_ST_ID).exec();
        expect(homeTeam).toMatchObject({
          wins: unplayable === "home" ? 0 : 1,
          losses: unplayable === "home" ? 1 : 0,
        });
        expect(awayTeam).toMatchObject({
          wins: unplayable === "away" ? 0 : 1,
          losses: unplayable === "away" ? 1 : 0,
        });
        expect(startFailed).toHaveBeenCalledOnce();
      } finally {
        startFailed.mockRestore();
        await testDb.close();
      }
    },
  );

  it("records decisive playoff outcomes on repeated startup failures", async () => {
    const { getDb } = await import("@storage/db");
    const engineAdapter = await import("@feat/gameplay/engineAdapter");

    const testDb = await makeTestDb();
    vi.mocked(getDb).mockResolvedValue(testDb as any);
    const startFailed = vi.spyOn(engineAdapter, "runNewEngineGameSim").mockResolvedValue(null);

    const away = makeRosterSnapshot("away_playoff");
    const home = makeRosterSnapshot("home_playoff");
    away.lineup = away.lineup.slice(0, 8);
    away.bench = [];
    home.lineup = home.lineup.slice(0, 8);
    home.bench = [];

    await testDb.seasons.insert({
      id: SEASON_ID,
      name: "Test Season",
      status: "active",
      createdAt: Date.now(),
      preset: "mini",
      seasonLength: "sprint",
      masterSeed: "testseed",
      leagues: [],
      tradeDeadlineGameDay: null,
      playoffFormat: FINAL_FORMAT,
      featureFlags: {},
      currentGameDay: 0,
      championTeamId: null,
      rulesetVersion: 1,
      awards: [],
    });

    await testDb.seasonTeams.bulkInsert([
      {
        id: HOME_ST_ID,
        seasonId: SEASON_ID,
        leagueId: "l_1",
        customTeamId: "ct_home",
        rosterSnapshot: home,
        wins: 0,
        losses: 0,
        ties: 0,
        runDifferential: 0,
      },
      {
        id: AWAY_ST_ID,
        seasonId: SEASON_ID,
        leagueId: "l_1",
        customTeamId: "ct_away",
        rosterSnapshot: away,
        wins: 0,
        losses: 0,
        ties: 0,
        runDifferential: 0,
      },
    ]);

    try {
      await testDb.seasonGames.insert({
        id: "sg_regular",
        seasonId: SEASON_ID,
        gameDay: 0,
        homeSeasonTeamId: HOME_ST_ID,
        awaySeasonTeamId: AWAY_ST_ID,
        seriesId: "regular",
        status: "completed",
        boxscore: { homeScore: 2, awayScore: 1 },
        derivedSeed: "regular",
        completedAt: 1,
        claimedBy: null,
      });
      const readGames = async () =>
        (await testDb.seasonGames.find().exec()).map((game) => game.toJSON());
      const season = (await testDb.seasons.findOne(SEASON_ID).exec())!.toJSON();
      const teams = (await testDb.seasonTeams.find().exec()).map((team) => team.toJSON());
      const scheduled = playoffGamesToAdd({ season, games: await readGames(), teams });
      expect(scheduled).toHaveLength(2);
      expect(scheduled[0].homeSeasonTeamId).toBe(scheduled[1].awaySeasonTeamId);
      await testDb.seasonGames.bulkInsert(scheduled);
      for (const game of scheduled) {
        expect(
          await runHeadlessGame({
            seasonGameId: game.id,
            claimToken: "tok_playoff",
            settleLater: true,
          }),
        ).toMatchObject({ status: "completed" });
      }
      const games = await readGames();
      const series = finalSeriesOf(games, { playoffFormat: FINAL_FORMAT });
      expect(series?.winner).toBe(AWAY_ST_ID);
      expect(series?.wins[AWAY_ST_ID]).toBe(2);
      expect(playoffGamesToAdd({ season, games, teams })).toHaveLength(0);
      expect(startFailed).toHaveBeenCalledTimes(2);
    } finally {
      startFailed.mockRestore();
      await testDb.close();
    }
  });
});
