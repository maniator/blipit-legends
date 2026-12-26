import "fake-indexeddb/auto";

import { getRxStorageMemory } from "rxdb/plugins/storage-memory";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import type { BallgameDb } from "@storage/db";
import { createTestDb } from "@test/helpers/db";

import { writeSeasonGameProgress } from "../storage/seasonGameProgress";
import { loadHomeLeagues } from "./homeLeagues";

let db: BallgameDb;
beforeEach(async () => {
  db = await createTestDb(getRxStorageMemory());
});
afterEach(async () => {
  await db.close();
  localStorage.clear();
});

const addSeason = (id: string, overrides: Record<string, unknown> = {}) =>
  db.seasons.insert({
    id,
    leagueId: `league_${id}`,
    name: `${id} League`,
    seasonNumber: 1,
    status: "active",
    preset: "mini",
    seasonLength: "sprint",
    masterSeed: id,
    rulesetVersion: 1,
    currentGameDay: 0,
    createdAt: 100,
    ...overrides,
  } as never);

const addGame = (seasonId: string, gameDay: number, completedAt: number | null) =>
  db.seasonGames.insert({
    id: `${seasonId}_${gameDay}`,
    seasonId,
    gameDay,
    homeSeasonTeamId: "h",
    awaySeasonTeamId: "a",
    seriesId: "s",
    status: completedAt === null ? "scheduled" : "completed",
    derivedSeed: "x",
    completedAt,
  } as never);

describe("loadHomeLeagues", () => {
  it("finds nothing before the first league", async () => {
    expect(await loadHomeLeagues(db)).toEqual({ inPlay: [], hasPastSeasons: false });
  });

  it("puts the league played last first, even if another one began later", async () => {
    await addSeason("Coast", { createdAt: 100, currentGameDay: 2 });
    await addGame("Coast", 1, 900);
    await addGame("Coast", 2, null);
    await addSeason("Hill", { createdAt: 500, currentGameDay: 1 });
    await addGame("Hill", 0, 600);
    const { inPlay } = await loadHomeLeagues(db);
    expect(inPlay.map(({ id }) => id)).toEqual(["Coast", "Hill"]);
    expect(inPlay[0]).toMatchObject({
      name: "Coast League",
      progress: expect.stringMatching(/^Day 3 \/ \d+$/),
    });
  });

  it("counts a game that was left before its end, on either engine", async () => {
    await addSeason("Coast", { currentGameDay: 1 });
    await addGame("Coast", 0, 900);
    await addSeason("Hill");
    await addGame("Hill", 0, null);
    await db.engineGames.insert({
      id: "Hill_0",
      seasonGameId: "Hill_0",
      status: "live",
      updated: 950,
      format: 1,
      body: { game: {}, app: {} },
    } as never);
    expect((await loadHomeLeagues(db)).inPlay[0].id).toBe("Hill");

    await addGame("Coast", 1, null);
    writeSeasonGameProgress({
      seed: "x",
      setup: { seasonGameId: "Coast_1" },
      stateSnapshot: { state: {}, rngState: null },
    } as never);
    const home = await loadHomeLeagues(db);
    expect(home.inPlay[0].id).toBe("Coast");
    // Incomplete records have no team names. Don't invent a matchup.
    expect(home.games).toBeUndefined();
  });

  it("uses locked team names and leaves completed games off the resume list", async () => {
    await addSeason("Coast", { currentGameDay: 1 });
    for (const [id, name] of [
      ["a", "Aces"],
      ["h", "Hawks"],
    ]) {
      await db.seasonTeams.insert({
        id,
        leagueId: "league_Coast",
        seasonId: "Coast",
        customTeamId: "ct_" + id,
        rosterSnapshot: { name, lineup: [], pitchers: [], schemaVersion: 1 },
        wins: 0,
        losses: 0,
        ties: 0,
        runDifferential: 0,
      });
    }
    for (const day of [0, 1]) {
      await addGame("Coast", day, day === 0 ? 900 : null);
      writeSeasonGameProgress({
        seed: "x",
        setup: { seasonGameId: `Coast_${day}` },
        stateSnapshot: { state: { inning: 5, score: [2, 1] }, rngState: null },
      } as never);
    }
    expect((await loadHomeLeagues(db)).games).toEqual([
      {
        id: "Coast_1",
        league: "Coast League",
        matchup: "Aces at Hawks",
        line: "2–1 · Inning 5",
        current: true,
      },
    ]);
  });

  it("puts a league that just began first", async () => {
    await addSeason("Coast", { currentGameDay: 1 });
    await addGame("Coast", 0, 900);
    await addSeason("Hill", { createdAt: 1000 });
    const { inPlay } = await loadHomeLeagues(db);
    expect(inPlay.map(({ id }) => id)).toEqual(["Hill", "Coast"]);
  });

  it.each(["complete", "abandoned"])("knows of a season that is %s", async (status) => {
    await addSeason("Coast", { status });
    expect(await loadHomeLeagues(db)).toEqual({ inPlay: [], hasPastSeasons: true });
  });
});
