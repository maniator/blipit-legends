import "fake-indexeddb/auto";

import type { SeasonGameRecord, SeasonRecord } from "@feat/league/storage/types";
import { getRxStorageMemory } from "rxdb/plugins/storage-memory";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import type { BallgameDb } from "@storage/db";
import { createTestDb } from "@test/helpers/db";
import { makeRosterSnapshot } from "@test/helpers/league";

import { loadLeagueGame, setUpLeagueGame } from "./leagueGame";

let db: BallgameDb;

const addSeason = async (
  season: Partial<SeasonRecord> = {},
  game: Partial<SeasonGameRecord> = {},
) => {
  await db.seasons.insert({
    id: "s_1",
    name: "Spring",
    status: "active",
    createdAt: 1,
    completedAt: null,
    preset: "mini",
    seasonLength: "sprint",
    masterSeed: "seed",
    leagues: [{ id: "lg", name: "League", teamIds: ["ct_away", "ct_home"], dhEnabled: true }],
    currentGameDay: 2,
    rulesetVersion: 1,
    userCustomTeamId: null,
    ...season,
  });
  const team = (key: string, city?: string) => ({
    id: `st_${key}`,
    seasonId: "s_1",
    leagueId: "lg",
    customTeamId: `ct_${key}`,
    rosterSnapshot: { ...makeRosterSnapshot(key), ...(city && { city }) },
    wins: 0,
    losses: 0,
    ties: 0,
    runDifferential: 0,
  });
  await db.seasonTeams.bulkInsert([team("away"), team("home", "Boise")]);
  await db.seasonGames.insert({
    id: "sg_1",
    seasonId: "s_1",
    leagueId: "lg",
    homeSeasonTeamId: "st_home",
    awaySeasonTeamId: "st_away",
    gameDay: 2,
    scheduledGameId: "g1",
    derivedSeed: "abc",
    status: "scheduled",
    claimedBy: null,
    ...game,
  } as SeasonGameRecord);
};

beforeEach(async () => {
  db = await createTestDb(getRxStorageMemory());
});

afterEach(async () => {
  await db.close();
});

describe("loadLeagueGame", () => {
  const matchup = {
    seasonId: "s_1",
    awayName: "away",
    homeName: "Boise home",
    finalGame: null,
    finalStory: "",
  };

  it("doesn't know a game that is not on this device", async () => {
    await addSeason();
    expect(await loadLeagueGame(db, "sg_elsewhere")).toEqual({ status: "unknown" });
  });

  it.each([
    [null, null],
    ["ct_away", 0],
    ["ct_home", 1],
    ["ct_other", null],
  ])("opens today's game, with %s's side as the player's", async (userCustomTeamId, side) => {
    await addSeason({ userCustomTeamId });
    expect(await loadLeagueGame(db, "sg_1")).toEqual({
      ...matchup,
      status: "open",
      playersSide: side,
    });
  });

  it.each(["active", "complete", "abandoned"] as const)(
    "shows the score of a finished game in a season that is %s",
    async (status) => {
      await addSeason(
        { status },
        { status: "completed", boxscore: { awayScore: 3, homeScore: 5 } },
      );
      expect(await loadLeagueGame(db, "sg_1")).toEqual({
        ...matchup,
        status: "finished",
        awayScore: 3,
        homeScore: 5,
      });
    },
  );

  it("does not open an unplayed game of a season that ended", async () => {
    await addSeason({ status: "abandoned" });
    expect(await loadLeagueGame(db, "sg_1")).toEqual({ ...matchup, status: "season_over" });
  });

  it("does not open a game of a later day", async () => {
    await addSeason({}, { gameDay: 3 });
    expect(await loadLeagueGame(db, "sg_1")).toEqual({ ...matchup, status: "not_yet", day: 4 });
  });
});

describe("setUpLeagueGame", () => {
  it("sets the game up from its own seed, linked to the season", async () => {
    await addSeason();
    expect(await setUpLeagueGame(db, "sg_1", { managedTeam: 1 })).toMatchObject({
      awayTeam: "ct_away",
      homeTeam: "ct_home",
      managedTeam: 1,
      seed: "abc",
      seasonGameId: "sg_1",
      disableSave: true,
    });
  });
});
