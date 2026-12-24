/**
 * Skipped league games are played by the real engine: they end like the same game watched on
 * screen, their stats count, and they tire the pitchers who appeared.
 */
import "fake-indexeddb/auto";

import * as React from "react";

import { NEW_ENGINE_HISTORY_VERSION } from "@feat/careerStats/storage/gameHistoryStore";
import { GameProviderWrapper, type State, useGameContext } from "@feat/gameplay/context/index";
import { getDefaultDecisionValues } from "@feat/gameplay/context/managerDecisionValues";
import { newEngine, runNewEngineGameSim } from "@feat/gameplay/engineAdapter";
import { usePitchDispatch } from "@feat/gameplay/hooks/usePitchDispatch";
import { summarizeGame } from "@feat/gameplay/sim/headless";
import { buildSetTeamsPayload } from "@feat/gameplay/utils/buildSetTeamsPayload";
import type { SeasonGameRecord, SeasonTeamRecord } from "@feat/league/storage/types";
import { settleActiveSeasons } from "@feat/league/utils/settleSeason";
import { applySeasonGameResult } from "@feat/leagues/utils/applySeasonGameResult";
import { buildSeasonGameSetup } from "@feat/leagues/utils/buildSeasonGameSetup";
import { getSeed, random, reinitSeed } from "@shared/utils/rng";
import { act, renderHook } from "@testing-library/react";
import { getRxStorageMemory } from "rxdb/plugins/storage-memory";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { type BallgameDb, getDb } from "@storage/db";
import { readStoredDocs } from "@storage/storedDocs";
import { createTestDb } from "@test/helpers/db";
import { makeGameSummary, makeRosterSnapshot } from "@test/helpers/league";

import { runHeadlessGame } from "./runHeadlessGame";

vi.mock("@storage/db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@storage/db")>()),
  getDb: vi.fn(),
}));

const SEASON_ID = "s_skip";
const HOME = "st_home";
const AWAY = "st_away";
const PITCHER_IDS = ["sp1", "sp2", "rp1", "rp2"];

let db: BallgameDb;

const addGame = (id: string, gameDay: number) =>
  db.seasonGames.insert({
    id,
    seasonId: SEASON_ID,
    gameDay,
    homeSeasonTeamId: HOME,
    awaySeasonTeamId: AWAY,
    seriesId: "ser",
    status: "scheduled",
    boxscore: null,
    derivedSeed: id.replace("sg_", ""),
    completedAt: null,
    claimedBy: null,
  });

const skip = (seasonGameId: string) => runHeadlessGame({ seasonGameId, claimToken: "tok" });

const readGame = async (id: string) =>
  (await db.seasonGames.findOne(id).exec())!.toJSON() as unknown as SeasonGameRecord;

const readTeam = async (id: string) =>
  (await db.seasonTeams.findOne(id).exec())!.toJSON() as unknown as SeasonTeamRecord;

const readDay = async () => (await db.seasons.findOne(SEASON_ID).exec())!.currentGameDay;

const readRest = async (playerId: string) => {
  const doc = await db.seasonPlayerState.findOne({ selector: { playerId } }).exec();
  return { daysRest: doc!.pitcherDaysRest, starts: doc!.pitcherStartsThisSeason };
};

const buildSetup = async (gameId: string) =>
  buildSeasonGameSetup(
    db,
    await readGame(gameId),
    await readTeam(HOME),
    await readTeam(AWAY),
    null,
  );

const pitcherRoles = [AWAY, HOME].map((id) => {
  const key = id.replace("st_", "");
  return Object.fromEntries(
    PITCHER_IDS.map((pitcher) => [`${key}_${pitcher}`, pitcher.startsWith("sp") ? "SP" : "RP"]),
  );
}) as [Record<string, "SP" | "RP">, Record<string, "SP" | "RP">];

/** Plays a game through React, as the game screen does. */
const watch = (setup: Awaited<ReturnType<typeof buildSetup>>): State => {
  const decisionValues = getDefaultDecisionValues();
  const { result } = renderHook(
    () => {
      const { dispatch, dispatchLog, log: _log, ...currentState } = useGameContext();
      const pitch = usePitchDispatch({
        dispatch,
        currentState,
        managerMode: false,
        strategy: "balanced",
        managedTeam: 0,
        skipDecision: false,
        dispatchLog,
        allTeamPitcherRoles: pitcherRoles,
        decisionValues,
      });
      return { dispatch, currentState, pitch };
    },
    {
      wrapper: ({ children }: { children: React.ReactNode }) => (
        <GameProviderWrapper newEngine={newEngine}>{children}</GameProviderWrapper>
      ),
    },
  );
  reinitSeed(setup.seed!);
  act(() => {
    result.current.dispatch({ type: "reset" });
    result.current.dispatch({
      type: "setTeams",
      payload: { ...buildSetTeamsPayload(setup), newEngineSeed: getSeed() ?? 0 },
    });
  });
  for (let i = 0; i < 2000 && !result.current.currentState.gameOver; i++) {
    act(() => result.current.pitch());
  }
  return result.current.currentState;
};

beforeEach(async () => {
  db = await createTestDb(getRxStorageMemory());
  vi.mocked(getDb).mockResolvedValue(db);
  await db.seasons.insert({
    id: SEASON_ID,
    name: "Skip",
    status: "active",
    createdAt: 1,
    preset: "mini",
    seasonLength: "sprint",
    masterSeed: "skip",
    leagues: [],
    currentGameDay: 0,
    rulesetVersion: 1,
  });
  for (const key of ["home", "away"]) {
    await db.seasonTeams.insert({
      id: `st_${key}`,
      seasonId: SEASON_ID,
      customTeamId: `ct_${key}`,
      leagueId: "lg",
      rosterSnapshot: makeRosterSnapshot(key),
      wins: 0,
      losses: 0,
      ties: 0,
      runDifferential: 0,
    });
    await db.seasonPlayerState.bulkInsert(
      PITCHER_IDS.map((pitcher) => ({
        id: `${SEASON_ID}:st_${key}:${key}_${pitcher}`,
        seasonId: SEASON_ID,
        seasonTeamId: `st_${key}`,
        playerId: `${key}_${pitcher}`,
        pitcherDaysRest: 3,
        pitcherAvailability: 1,
        pitcherStartsThisSeason: 0,
      })),
    );
  }
  await addGame("sg_1", 0);
  await addGame("sg_2", 1);
  await addGame("sg_3", 2);
});

afterEach(async () => {
  vi.restoreAllMocks();
  await db.close();
});

describe("playing a skipped game", () => {
  it.each(["sg_1", "sg_2", "sg_3"])("ends %s exactly as if it had been watched", async (id) => {
    const setup = await buildSetup(id);

    // Today's engine writes the play-by-play only for a game on screen.
    const { plays, ...watched } = watch(setup);
    expect(plays?.length).toBeGreaterThan(0);
    const skippedGame = (await runNewEngineGameSim({
      setup: { ...setup, seed: setup.seed! },
    }))!.finalState;
    const { plays: _skippedPlays, ...skipped } = skippedGame;

    expect(watched.gameOver).toBe(true);
    // Career stats are stored under this id, so a game counts once however it is played.
    expect(watched.gameInstanceId).toBe(id);
    expect(skipped).toEqual(watched);
  });

  it("tells the game how rested each pitcher is", async () => {
    const tired = { selector: { playerId: "home_rp1" } };
    await (await db.seasonPlayerState.findOne(tired).exec())!.patch({ pitcherAvailability: 0.3 });
    const { home, away } = (await buildSetup("sg_1")).playerOverrides;
    expect(home.home_rp1.condition).toBe(0.3);
    expect(home.home_rp2.condition).toBe(1);
    expect(away.away_rp1.condition).toBe(1);
  });

  it("does not disturb the random numbers of a game being played on screen", async () => {
    const setup = await buildSetup("sg_1");
    reinitSeed("live");
    const undisturbed = [random(), random(), random()];

    reinitSeed("live");
    const before = random();
    await runNewEngineGameSim({ setup: { ...setup, seed: setup.seed! } });

    expect([before, random(), random()]).toEqual(undisturbed);
  });
});

describe("what a skipped game leaves behind", () => {
  it("stores a box score and stats that add up to the result", async () => {
    const outcome = await skip("sg_1");
    if (outcome.status !== "completed") throw new Error(outcome.status);

    const { boxscore } = await readGame("sg_1");
    const { homeScore, awayScore, lineScore, hits } = boxscore as unknown as ReturnType<
      typeof summarizeGame
    >;
    const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
    expect([awayScore, homeScore]).toEqual([outcome.awayScore, outcome.homeScore]);
    expect(lineScore.map(sum)).toEqual([awayScore, homeScore]);

    const [run] = await readStoredDocs(db.completedGames, ["sg_1"]);
    expect(run.schemaVersion, "played by the new engine").toBe(NEW_ENGINE_HISTORY_VERSION);
    const batters = await db.batterGameStats.find({ selector: { gameId: "sg_1" } }).exec();
    const pitchers = await db.pitcherGameStats.find({ selector: { gameId: "sg_1" } }).exec();
    for (const [i, teamId] of ["ct_away", "ct_home"].entries()) {
      const batting = batters.filter((row) => row.teamId === teamId);
      const against = pitchers.filter((row) => row.opponentTeamId === teamId);
      expect(sum(batting.map((row) => row.batting.hits))).toBe(hits[i]);
      expect(sum(against.map((row) => row.runsAllowed))).toBe([awayScore, homeScore][i]);
    }
  });

  it("writes every stat row once when an interrupted game is played again", async () => {
    // The app closes after the stats and before the result.
    const teams = vi.spyOn(db.seasonTeams, "findByIds").mockImplementation(() => {
      throw new Error("the app closed");
    });
    await expect(skip("sg_1")).rejects.toThrow("the app closed");
    teams.mockRestore();
    expect(await readGame("sg_1")).toMatchObject({ status: "scheduled", boxscore: null });
    const rows = async () => (await db.batterGameStats.find().exec()).map((row) => row.toJSON());
    const firstRows = await rows();
    expect(firstRows.length).toBeGreaterThan(17);

    await skip("sg_1");

    expect(await readGame("sg_1")).toMatchObject({ status: "completed" });
    expect(await rows()).toEqual(firstRows);
  });

  it("tires the pitchers who appeared and gives the next start to the next starter", async () => {
    await skip("sg_1");

    const { pitchers } = (await readGame("sg_1")).boxscore as unknown as {
      pitchers: [string[], string[]];
    };
    expect(pitchers.map(([starter]) => starter)).toEqual(["away_sp1", "home_sp1"]);
    for (const playerId of ["home", "away"].flatMap((key) => PITCHER_IDS.map((p) => `${key}_${p}`)))
      expect(await readRest(playerId)).toEqual({
        daysRest: pitchers.flat().includes(playerId) ? 0 : 4,
        starts: playerId.endsWith("sp1") ? 1 : 0,
      });
    expect((await buildSetup("sg_2")).playerOverrides.startingPitcherIdx).toEqual([1, 1]);
  });

  it("frees the game again when it cannot be played", async () => {
    vi.spyOn(db.seasonPlayerState.storageInstance, "query").mockRejectedValueOnce(
      new Error("db down"),
    );

    await expect(skip("sg_1")).rejects.toThrow("db down");

    expect(await readGame("sg_1")).toMatchObject({ status: "scheduled", claimedBy: null });
  });
});

describe("counting innings", () => {
  const finished = { score: [1, 2], inningRuns: [[], []], playLog: [] } as unknown as State;

  it("does not count the inning after the last out", () => {
    const summary = summarizeGame({ ...finished, inning: 10, atBat: 0 });
    expect(summary.innings).toBe(9);
    expect(summary.lineScore[0]).toHaveLength(9);
  });

  it("counts an inning that ended in a walk-off or needed no bottom half", () => {
    expect(summarizeGame({ ...finished, inning: 9, atBat: 1 }).innings).toBe(9);
  });
});

describe("finishing a watched game", () => {
  const result = makeGameSummary({
    homeScore: 3,
    awayScore: 1,
    pitchers: [["away_sp1", "away_rp1"], ["home_sp1"]],
  });

  it("tires pitchers too", async () => {
    await applySeasonGameResult(db, "sg_1", result);

    expect(await readRest("home_sp1")).toEqual({ daysRest: 0, starts: 1 });
    expect(await readRest("away_rp1")).toEqual({ daysRest: 0, starts: 0 });
    expect(await readRest("home_rp1")).toEqual({ daysRest: 4, starts: 0 });
  });

  it("catches up when the app closed right after the result was stored", async () => {
    const teams = vi.spyOn(db.seasonTeams, "find").mockImplementation(() => {
      throw new Error("the app closed");
    });
    await applySeasonGameResult(db, "sg_1", result);
    teams.mockRestore();
    expect(await readTeam(HOME)).toMatchObject({ wins: 0 });
    expect(await readDay()).toBe(0);

    // Twice, because opening the season again must not count anything twice.
    await settleActiveSeasons(db);
    await settleActiveSeasons(db);

    expect(await readTeam(HOME)).toMatchObject({ wins: 1, losses: 0, runDifferential: 2 });
    expect(await readTeam(AWAY)).toMatchObject({ wins: 0, losses: 1, runDifferential: -2 });
    expect(await readDay()).toBe(1);
    expect(await readRest("home_sp1")).toEqual({ daysRest: 0, starts: 1 });
    expect(await readRest("home_rp1")).toEqual({ daysRest: 4, starts: 0 });
  });

  it("leaves results from before box scores as they are", async () => {
    await db.seasonGames
      .findOne("sg_1")
      .patch({ status: "completed", boxscore: { homeScore: 7, awayScore: 2 } });

    await settleActiveSeasons(db);

    expect((await readGame("sg_1")).boxscore).toEqual({ homeScore: 7, awayScore: 2 });
    expect(await readTeam(HOME)).toMatchObject({ wins: 1, runDifferential: 5 });
    expect(await readRest("home_sp1")).toEqual({ daysRest: 3, starts: 0 });
  });
});
