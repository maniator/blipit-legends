/**
 * How a season ends, with real headless games: however the last game is played, every
 * game counts and a champion is crowned.
 */
import "fake-indexeddb/auto";

import { HEAD_TO_HEAD_RULESET } from "@blipit/league";
import { _resetLockCacheForTests } from "@feat/customTeams/storage/customTeamStore";
import { completeSeasonIfFinished } from "@feat/league/utils/completeSeason";
import { deriveStandings } from "@feat/league/utils/deriveStandings";
import { applySeasonGameResult } from "@feat/leagues/utils/applySeasonGameResult";
import { sendEvent } from "@shared/utils/analytics";
import { getRxStorageMemory } from "rxdb/plugins/storage-memory";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { type BallgameDb, getDb } from "@storage/db";
import { createTestDb } from "@test/helpers/db";
import { makeGameSummary, makeRosterSnapshot } from "@test/helpers/league";

import { makeLeagueStore } from "./leagueStore";
import type { SeasonGameRecord, SeasonRecord } from "./types";

vi.mock("@shared/utils/analytics", () => ({ sendEvent: vi.fn() }));
vi.mock("@storage/db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@storage/db")>()),
  getDb: vi.fn(),
}));

const SEASON_ID = "s_finish";
const [USER, A, B, C] = ["st_user", "st_a", "st_b", "st_c"];

let db: BallgameDb;
let store: ReturnType<typeof makeLeagueStore>;

const addGame = (id: string, gameDay: number, home: string, away: string) =>
  db.seasonGames.insert({
    id,
    seasonId: SEASON_ID,
    gameDay,
    homeSeasonTeamId: home,
    awaySeasonTeamId: away,
    seriesId: `ser_${id}`,
    status: "scheduled",
    boxscore: null,
    derivedSeed: id,
    completedAt: null,
    claimedBy: null,
  });

const readSeason = async () =>
  (await db.seasons.findOne(SEASON_ID).exec())!.toJSON() as unknown as SeasonRecord;

const pendingCount = async () =>
  (await store.getSeasonGames(SEASON_ID)).filter((g) => g.status !== "completed").length;

const standingsLeader = async () => {
  const games = await store.getSeasonGames(SEASON_ID, "completed");
  return deriveStandings(games as SeasonGameRecord[], [USER, A, B, C], 1)[0].seasonTeamId;
};

beforeEach(async () => {
  vi.mocked(sendEvent).mockClear();
  db = await createTestDb(getRxStorageMemory());
  vi.mocked(getDb).mockResolvedValue(db);
  store = makeLeagueStore(() => Promise.resolve(db));
  await db.seasons.insert({
    id: SEASON_ID,
    name: "Finish",
    status: "active",
    createdAt: 1,
    preset: "mini",
    seasonLength: "sprint",
    masterSeed: "finish",
    leagues: [{ id: "lg", name: "League", teamIds: ["ct_u", "ct_a"], dhEnabled: false }],
    currentGameDay: 0,
    rulesetVersion: 1,
  });
  await db.seasonTeams.bulkInsert(
    [USER, A, B, C].map((id) => ({
      id,
      seasonId: SEASON_ID,
      customTeamId: `ct_${id}`,
      leagueId: "lg",
      rosterSnapshot: makeRosterSnapshot(id),
      wins: 0,
      losses: 0,
      ties: 0,
      runDifferential: 0,
    })),
  );
});

afterEach(async () => {
  _resetLockCacheForTests();
  await db.close();
});

describe("season finish", () => {
  it("plays the other teams' remaining games before a managed season ends", async () => {
    await addGame("sg_1_user", 0, USER, A);
    await addGame("sg_2_other", 0, B, C);
    await addGame("sg_3_other", 1, B, A);

    const before = await store.advanceSeason({ seasonId: SEASON_ID, userSeasonTeamId: USER });
    expect(before).toMatchObject({ nextGameId: "sg_1_user", seasonComplete: false });
    await applySeasonGameResult(db, "sg_1_user", makeGameSummary({ homeScore: 2, awayScore: 1 }));
    expect((await readSeason()).status).toBe("active");

    const after = await store.advanceSeason({ seasonId: SEASON_ID, userSeasonTeamId: USER });

    expect(after).toEqual({ nextGameId: null, gamesSimulated: 2, seasonComplete: true });
    expect(await pendingCount()).toBe(0);
    const season = await readSeason();
    expect(season.status).toBe("complete");
    expect(season.championTeamId).toBe(await standingsLeader());
  });

  it("plays a game that was left in progress before it ends a managed season", async () => {
    await addGame("sg_1_other", 0, B, C);
    await db.seasonGames.findOne("sg_1_other").patch({ status: "in_progress" });

    const result = await store.advanceSeason({ seasonId: SEASON_ID, userSeasonTeamId: USER });

    expect(result).toEqual({ nextGameId: null, gamesSimulated: 1, seasonComplete: true });
    expect((await readSeason()).status).toBe("complete");
  });

  it("moves the day on, and crowns a champion, when games are simulated one by one", async () => {
    await addGame("sg_1", 0, USER, A);
    await addGame("sg_2", 0, B, C);
    await addGame("sg_3", 1, B, A);

    await store.simulateGame(SEASON_ID, "sg_2");
    expect(await pendingCount()).toBe(2);
    expect(await readSeason()).toMatchObject({ status: "active", currentGameDay: 0 });

    await store.simulateGame(SEASON_ID, "sg_1");
    expect(await readSeason()).toMatchObject({ status: "active", currentGameDay: 1 });

    await store.simulateGame(SEASON_ID, "sg_3");
    const season = await readSeason();
    expect(season.status).toBe("complete");
    expect(season.championTeamId).toBe(await standingsLeader());
  });

  it("crowns a champion as soon as the last game has been watched", async () => {
    await addGame("sg_1", 0, A, B);

    await applySeasonGameResult(db, "sg_1", makeGameSummary({ homeScore: 1, awayScore: 5 }));

    expect(await readSeason()).toMatchObject({ status: "complete", championTeamId: B });
    // Settling it again, as another tab may, is no second finish.
    await completeSeasonIfFinished(db, SEASON_ID);
    expect(vi.mocked(sendEvent).mock.calls).toEqual([
      ["league_finished", { teams: 2, games: expect.any(Number) }],
    ]);
  });

  it("crowns a champion for a season already left without one, on the next simulated day", async () => {
    await addGame("sg_1", 0, A, B);
    await db.seasonGames.findOne("sg_1").patch({
      status: "completed",
      boxscore: { homeScore: 4, awayScore: 0 },
    });

    expect(await store.simulateNextDay(SEASON_ID)).toEqual({
      gamesSimulated: 0,
      seasonComplete: true,
    });
    expect(await readSeason()).toMatchObject({ status: "complete", championTeamId: A });
  });

  it("leaves an abandoned season alone", async () => {
    await addGame("sg_1", 0, A, B);
    await db.seasons.findOne(SEASON_ID).patch({ status: "abandoned" });

    await applySeasonGameResult(db, "sg_1", makeGameSummary({ homeScore: 4, awayScore: 0 }));

    expect((await readSeason()).status).toBe("abandoned");
    expect(sendEvent).not.toHaveBeenCalled();
  });

  it("keeps the result when completing the season fails", async () => {
    await addGame("sg_1", 0, A, B);
    vi.spyOn(db.seasonTeams, "find").mockImplementation(() => {
      throw new Error("db down");
    });

    await expect(
      applySeasonGameResult(db, "sg_1", makeGameSummary({ homeScore: 4, awayScore: 0 })),
    ).resolves.toBe(true);

    expect((await db.seasonGames.findOne("sg_1").exec())?.status).toBe("completed");
    vi.restoreAllMocks();
  });
});

it.each([
  { rulesetVersion: HEAD_TO_HEAD_RULESET - 1, champion: A, reason: "run differential" },
  { rulesetVersion: HEAD_TO_HEAD_RULESET, champion: USER, reason: "the game between them" },
])("settles a tie for the title by $reason (rules $rulesetVersion)", async (rules) => {
  await (await db.seasons.findOne(SEASON_ID).exec())!.patch({
    rulesetVersion: rules.rulesetVersion,
  });
  await db.seasonGames.find().remove();
  const results = [
    ["tie1", USER, 2, 1, A],
    ["tie2", B, 1, 0, USER],
    ["tie3", A, 20, 0, B],
    ["tie4", USER, 1, 0, C],
    ["tie5", A, 1, 0, C],
  ] as const;
  for (const [day, [id, home, homeScore, awayScore, away]] of results.entries()) {
    await addGame(id, day, home, away);
    const game = (await db.seasonGames.findOne(id).exec())!;
    await game.patch({ status: "completed", boxscore: { homeScore, awayScore } });
  }

  await completeSeasonIfFinished(db, SEASON_ID);

  expect(await readSeason()).toMatchObject({ status: "complete", championTeamId: rules.champion });
});
