/**
 * Integration tests for runHeadlessGame (10-step atomic flow).
 * Uses in-memory RxDB for isolation.
 */
import "fake-indexeddb/auto";

import { seasonGamesCollectionConfig } from "@feat/league/storage/seasonGamesSchema";
import { seasonPlayerStateCollectionConfig } from "@feat/league/storage/seasonPlayerStateSchema";
import { seasonsCollectionConfig } from "@feat/league/storage/seasonsSchema";
import { seasonTeamsCollectionConfig } from "@feat/league/storage/seasonTeamsSchema";
import { deriveScheduledGameSeed } from "@feat/league/utils/deriveScheduledGameSeed";
import { getRngState, getSeed, random, reinitSeed } from "@shared/utils/rng";
import { createRxDatabase } from "rxdb";
import { getRxStorageMemory } from "rxdb/plugins/storage-memory";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { runHeadlessGame } from "./runHeadlessGame";

vi.mock("@storage/db", () => ({ getDb: vi.fn() }));

// Mock GameHistoryStore so runHeadlessGame's step-9b gameHistory commit does not
// attempt to open the completedGames collection (not present in makeTestDb).
vi.mock("@feat/careerStats/storage/gameHistoryStore", () => ({
  GameHistoryStore: {
    commitCompletedGame: vi.fn().mockResolvedValue(undefined),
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

  it("returns the floating game's exact random stream even if a fixture fails mid-play", async () => {
    const { getDb } = await import("@storage/db");
    const sim = await import("@feat/gameplay/sim/headless");
    vi.mocked(getDb).mockResolvedValue(db as unknown as Awaited<ReturnType<typeof getDb>>);
    // Both zero and an advanced cursor are legal and distinct from a fresh generator.
    const seed = reinitSeed("0");
    random();
    const cursor = getRngState();
    const failed = vi.spyOn(sim, "runHeadlessGameSim").mockImplementationOnce(() => {
      random();
      throw new Error("interrupted fixture");
    });
    try {
      await expect(
        runHeadlessGame({ seasonGameId: GAME_ID, claimToken: "interrupted" }),
      ).rejects.toThrow("interrupted fixture");
      expect(getSeed()).toBe(seed);
      expect(getRngState()).toBe(cursor);
      const next = random();
      reinitSeed("0");
      random();
      expect(next).toBe(random());
      const fixture = await db.seasonGames.findOne(GAME_ID).exec();
      expect(fixture?.completedAt).toBeNull();
      expect(fixture?.boxscore).toBeNull();
    } finally {
      failed.mockRestore();
    }
  });

  it("completes a scheduled game (happy path)", async () => {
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
        rosterSnapshot: ROSTER_SNAP,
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
        rosterSnapshot: ROSTER_SNAP,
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

    // A user may advance a league while watching a floating game. The
    // headless fixture never changes the next pitch in that live game.
    const seed = reinitSeed("broadcast");
    random();
    const expectedNext = random();
    reinitSeed("broadcast");
    random();
    const cursor = getRngState();
    const result = await runHeadlessGame({
      seasonGameId: gameId,
      claimToken: "tok_happy",
    });

    expect(result.status).toBe("completed");
    expect(getSeed()).toBe(seed);
    expect(getRngState()).toBe(cursor);
    expect(random()).toBe(expectedNext);

    // Verify the game is now completed.
    const updatedGame = await testDb.seasonGames.findOne(gameId).exec();
    expect(updatedGame?.status).toBe("completed");

    // Verify step-9b: GameHistoryStore.commitCompletedGame called with customTeamIds.
    const { GameHistoryStore } = await import("@feat/careerStats/storage/gameHistoryStore");
    expect(GameHistoryStore.commitCompletedGame).toHaveBeenCalledWith(
      gameId,
      expect.objectContaining({
        homeTeamId: "ct_home",
        awayTeamId: "ct_away",
      }),
      [],
      [],
    );

    await testDb.close();
  });
});
