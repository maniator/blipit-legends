import "fake-indexeddb/auto";

import { scheduledTimeOfDay } from "@blipit/league";
import { NEW_ENGINE_HISTORY_VERSION } from "@feat/careerStats/storage/gameHistoryStore";
import { runHeadlessGame } from "@feat/league/sim/runHeadlessGame";
import type { SeasonGameRecord } from "@feat/league/storage/types";
import { getRxStorageMemory } from "rxdb/plugins/storage-memory";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { type BallgameDb, getDb } from "@storage/db";
import { readStoredDocs } from "@storage/storedDocs";
import type { BatterGameStatRecord, CompletedGameRecord } from "@storage/types";
import { createTestDb } from "@test/helpers/db";
import { makeRosterSnapshot } from "@test/helpers/league";

import { loadGameBreakdown } from "./gameBreakdown";

vi.mock("@storage/db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@storage/db")>()),
  getDb: vi.fn(),
}));

const SEASON_ID = "s_1";
let db: BallgameDb;

const addTeam = (key: "home" | "away") =>
  db.seasonTeams.insert({
    id: `st_${key}`,
    seasonId: SEASON_ID,
    customTeamId: `ct_${key}`,
    leagueId: "lg",
    rosterSnapshot: { ...makeRosterSnapshot(key), city: "Port", abbreviation: key.slice(0, 3) },
    wins: 0,
    losses: 0,
    ties: 0,
    runDifferential: 0,
  });

const addGame = (id: string, overrides: Partial<SeasonGameRecord> = {}) =>
  db.seasonGames.insert({
    id,
    seasonId: SEASON_ID,
    gameDay: 4,
    homeSeasonTeamId: "st_home",
    awaySeasonTeamId: "st_away",
    seriesId: "ser",
    status: "scheduled",
    boxscore: null,
    derivedSeed: id,
    completedAt: null,
    claimedBy: null,
    ...overrides,
  });

/** A game finished before 2026-12-22, when only the score was kept with the season. */
const addOldGame = (id: string) =>
  addGame(id, { status: "completed", boxscore: { homeScore: 3, awayScore: 5 } });

const addRun = (id: string, overrides: Partial<CompletedGameRecord>) =>
  db.completedGames.insert({
    id,
    playedAt: 1,
    seed: "old",
    rngState: 1,
    homeTeamId: "ct_home",
    awayTeamId: "ct_away",
    homeScore: 3,
    awayScore: 5,
    innings: 10,
    schemaVersion: 1,
    ...overrides,
  });

const addBatter = (gameId: string, playerId: string) => {
  const row: BatterGameStatRecord = {
    id: `${gameId}:ct_away:${playerId}`,
    gameId,
    teamId: "ct_away",
    opponentTeamId: "ct_home",
    playerId,
    nameAtGameTime: playerId,
    role: "batter",
    batting: {
      atBats: 4,
      hits: 1,
      walks: 0,
      strikeouts: 0,
      rbi: 0,
      singles: 1,
      doubles: 0,
      triples: 0,
      homers: 0,
      sacFlies: 0,
    },
    createdAt: 1,
    schemaVersion: 1,
  };
  return db.batterGameStats.insert(row);
};

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

beforeEach(async () => {
  db = await createTestDb(getRxStorageMemory());
  vi.mocked(getDb).mockResolvedValue(db);
  await db.seasons.insert({
    id: SEASON_ID,
    name: "Spring",
    status: "active",
    createdAt: 1,
    preset: "mini",
    seasonLength: "sprint",
    masterSeed: "m",
    leagues: [],
    currentGameDay: 0,
    rulesetVersion: 1,
  });
  await addTeam("home");
  await addTeam("away");
});

afterEach(async () => {
  await db.close();
});

describe("loadGameBreakdown", () => {
  it("adds up for skipped games on the new engine, with errors and its own winner and loser", async () => {
    const ids = Array.from({ length: 10 }, (_, i) => `sg${i}`);
    for (const id of ids) await addGame(id);
    for (const id of ids) {
      expect(await runHeadlessGame({ seasonGameId: id, claimToken: "t" })).toMatchObject({
        status: "completed",
      });
      const { teams, lineScore, missing, pitchersOfRecord } = (await loadGameBreakdown(db, id))!;
      expect(missing).toEqual([]);
      const [away, home] = teams;
      for (const [side, team, opponent] of [
        [0, away, home],
        [1, home, away],
      ] as const) {
        expect(sum(lineScore![side])).toBe(team.runs);
        expect(sum(team.batters.map(({ batting }) => batting.hits))).toBe(team.hits);
        expect(sum(opponent.pitchers.map((row) => row.runsAllowed))).toBe(team.runs);
        expect(team.errors).toBeGreaterThanOrEqual(0);
        expect(team.errorsBy).toHaveLength(team.errors!);
        const played = [...team.batters, ...team.pitchers].map(({ playerId }) => playerId);
        expect(played.filter((one) => !team.playersWithSeasonPage.has(one))).toEqual([]);
      }
      const [winner, loser] = away.runs > home.runs ? [away, home] : [home, away];
      expect(winner.pitchers.map(({ playerId }) => playerId)).toContain(pitchersOfRecord?.winnerId);
      expect(loser.pitchers.map(({ playerId }) => playerId)).toContain(pitchersOfRecord?.loserId);
      const [run] = await readStoredDocs(db.completedGames, [id]);
      expect(run).toMatchObject({ schemaVersion: NEW_ENGINE_HISTORY_VERSION, rngState: null });
    }
  }, 60_000);

  it("puts a substitute behind the player they came in for", async () => {
    const officialScore = { errors: [2, 0], winnerId: "home_sp1", loserId: "away_sp1" };
    const battingOrder = [[["away_b1", "away_bench"], ["away_b2"]], []];
    const boxscore = { homeScore: 3, awayScore: 0, officialScore, battingOrder };
    // Older games of the new engine kept only how many errors there were.
    await addGame("sg", { status: "completed", boxscore });
    await addRun("sg", {});
    for (const id of ["away_b2", "away_bench", "away_b1"]) await addBatter("sg", id);
    const { teams } = (await loadGameBreakdown(db, "sg"))!;
    expect(teams[0].batters.map(({ playerId }) => playerId)).toEqual([
      "away_b1",
      "away_bench",
      "away_b2",
    ]);
    expect(teams.map(({ errors }) => errors)).toEqual([2, 0]);
    expect(teams.map(({ errorsBy }) => errorsBy)).toEqual([[], []]);
    expect([...teams[0].substitutes]).toEqual(["away_bench"]);
  });

  it("names who made errors only when it knows all of them", async () => {
    const officialScore = { errors: [2, 2], winnerId: "home_sp1", loserId: "away_sp1" };
    const errorsBy = [["away_b1", "away_sp1"], ["home_b1"]];
    const boxscore = { homeScore: 3, awayScore: 0, officialScore, errorsBy };
    await addGame("sg", { status: "completed", boxscore });
    const { teams } = (await loadGameBreakdown(db, "sg"))!;
    expect(teams[0].errorsBy.map(({ playerId }) => playerId)).toEqual(["away_b1", "away_sp1"]);
    expect(teams[0].errorsBy.every(({ name }) => name.length > 0)).toBe(true);
    expect(teams[1].errorsBy).toEqual([]);
  });

  it("lists batters in lineup order and names the teams", async () => {
    await addGame("sg");
    await runHeadlessGame({ seasonGameId: "sg", claimToken: "t" });
    const { teams, gameDay } = (await loadGameBreakdown(db, "sg"))!;
    expect(gameDay).toBe(4);
    expect(teams[0].names).toEqual({ full: "Port away", short: "awa" });
    expect(teams[0].batters.slice(0, 3).map(({ playerId }) => playerId)).toEqual([
      "away_b1",
      "away_b2",
      "away_b3",
    ]);
  });

  it("draws a saved team's own mascot, and a deleted team's from its name in the season", async () => {
    const now = "2026-12-22T00:00:00.000Z";
    await db.teams.insert({
      id: "ct_away",
      schemaVersion: 1,
      createdAt: now,
      updatedAt: now,
      name: "Foxes",
      logo: { mascot: "bear" },
    } as Parameters<typeof db.teams.insert>[0]);
    await addGame("sg");
    await runHeadlessGame({ seasonGameId: "sg", claimToken: "t" });
    const { teams } = (await loadGameBreakdown(db, "sg"))!;
    expect(teams[0].logo).toMatchObject({ id: "ct_away", name: "Foxes", logo: { mascot: "bear" } });
    expect(teams[1].logo).toMatchObject({ id: "ct_home", name: "home", city: "Port" });
  });

  it("says that an old skipped game was never played", async () => {
    await addOldGame("old");
    await addRun("old", { rngState: null, innings: 9 });
    const breakdown = (await loadGameBreakdown(db, "old"))!;
    expect(breakdown).toMatchObject({
      missing: ["never-played"],
      lineScore: null,
      innings: null,
      pitchersOfRecord: null,
    });
    expect(breakdown.teams.map(({ runs, hits }) => ({ runs, hits }))).toEqual([
      { runs: 5, hits: null },
      { runs: 3, hits: null },
    ]);
  });

  it("finds the players of an old watched game, saved under another id", async () => {
    await addOldGame("old");
    await addRun("another_season", { seed: "different" });
    await addBatter("another_season", "away_b9");
    await addRun("game_x", {});
    await addBatter("game_x", "away_bench");
    await addBatter("game_x", "away_b2");
    const { teams, innings, missing } = (await loadGameBreakdown(db, "old"))!;
    expect(teams[0].batters.map(({ playerId }) => playerId)).toEqual(["away_b2", "away_bench"]);
    // Season pages only count games saved under the season game's own id.
    expect(teams[0].playersWithSeasonPage.size).toBe(0);
    expect(innings).toBe(9);
    expect(missing).toContain("line-score");
  });

  it("doesn't take a game of another season from the same seed for its own", async () => {
    await addOldGame("old");
    // The same teams, seed and score, but not this season's players' lines.
    await addRun("sg_twin", { seed: "old" });
    await addBatter("sg_twin", "away_b1");
    const { teams, missing } = (await loadGameBreakdown(db, "old"))!;
    expect(teams[0].batters).toEqual([]);
    expect(missing).toEqual(["line-score", "player-stats"]);
  });

  it("counts the innings of an old game that the home team won as they were saved", async () => {
    const score = { homeScore: 4, awayScore: 3 };
    await addGame("old", { status: "completed", boxscore: score });
    await addRun("game_x", { ...score, innings: 11, seed: "old" });
    expect((await loadGameBreakdown(db, "old"))!.innings).toBe(11);
  });

  it("shows only the score when nothing else was saved", async () => {
    await addOldGame("old");
    expect((await loadGameBreakdown(db, "old"))!.missing).toEqual(["line-score", "player-stats"]);
  });

  it("says when the game was played, by its schedule", async () => {
    const ids = Array.from({ length: 12 }, (_, i) => `game-${i}`);
    for (const id of ids) await addOldGame(id);
    const times = await Promise.all(
      ids.map(async (id) => (await loadGameBreakdown(db, id))!.timeOfDay),
    );
    expect(times).toEqual(ids.map(scheduledTimeOfDay));
    expect(new Set(times).size).toBe(3);
  });

  it("recognizes a forfeit", async () => {
    await addGame("ff", {
      status: "completed",
      boxscore: { homeScore: 9, awayScore: 0, innings: 9, lineScore: [[], []], hits: [0, 0] },
    });
    const { missing, lineScore } = (await loadGameBreakdown(db, "ff"))!;
    expect(missing).toEqual(["forfeit"]);
    expect(lineScore).toBeNull();
  });

  it("has nothing for a game that isn't finished or doesn't exist", async () => {
    await addGame("sg");
    expect(await loadGameBreakdown(db, "sg")).toBeNull();
    expect(await loadGameBreakdown(db, "nope")).toBeNull();
  });
});
