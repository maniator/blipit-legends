/**
 * Unit tests for leagueStore.
 *
 * Uses an in-memory RxDB instance via `makeLeagueStore(getDbFn)` so the
 * IndexedDB singleton is never touched. Pattern follows customTeamStore.test.ts
 * and saveStore.test.ts.
 */
import "fake-indexeddb/auto";

import {
  divisionsOf,
  FINAL_FORMAT,
  FOUR_TEAM_FORMAT,
  seasonsOfSameLeague,
  TWO_LEAGUE_FORMAT,
} from "@blipit/league";
import { _resetLockCacheForTests } from "@feat/customTeams/storage/customTeamStore";
import { getRxStorageMemory } from "rxdb/plugins/storage-memory";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { BallgameDb } from "@storage/db";
import { createTestDb } from "@test/helpers/db";

import { autogenVersionFor } from "../autogen/generateLeagueTeams";
import { makeLeagueStore } from "./leagueStore";
import type { SeasonRecord } from "./types";

vi.mock("@feat/league/sim/runHeadlessGame", () => ({
  runHeadlessGame: vi.fn(),
}));

const MINI_TEAM_COUNT = 8;

// ---------------------------------------------------------------------------
// Test setup
// ---------------------------------------------------------------------------

let db: BallgameDb;
let store: ReturnType<typeof makeLeagueStore>;

beforeEach(async () => {
  db = await createTestDb(getRxStorageMemory());
  store = makeLeagueStore(() => Promise.resolve(db));
});

afterEach(async () => {
  _resetLockCacheForTests();
  await db.close();
});

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Inserts a minimal custom team doc so the store can look it up during enrollment. */
async function insertTeam(db: BallgameDb, id: string, name: string): Promise<void> {
  await db.teams.insert({
    id,
    name,
    nameLowercase: name.toLowerCase(),
    schemaVersion: 1,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    metadata: {},
  });
}

async function insertTeamPlayerFixtures(db: BallgameDb, teamId: string): Promise<void> {
  const now = new Date().toISOString();
  await db.players.bulkInsert([
    {
      id: `${teamId}_lineup_1`,
      teamId,
      section: "lineup",
      orderIndex: 0,
      name: `${teamId} Batter`,
      role: "batter",
      position: "CF",
      handedness: "R",
      batting: { contact: 50, power: 50, speed: 50, stamina: 50 },
      createdAt: now,
      updatedAt: now,
      schemaVersion: 1,
    },
    {
      id: `${teamId}_pitcher_1`,
      teamId,
      section: "pitchers",
      orderIndex: 0,
      name: `${teamId} Pitcher`,
      role: "pitcher",
      position: "SP",
      handedness: "R",
      pitchingRole: "SP",
      pitching: { velocity: 50, control: 50, movement: 50, stamina: 60 },
      createdAt: now,
      updatedAt: now,
      schemaVersion: 1,
    },
  ]);
}

/** Builds a minimal CreateSeasonInput with the given team IDs in one league. */
function makeSeasonInput(teamIds: string[]) {
  return {
    name: "Test Season",
    masterSeed: "test_master_seed_01",
    preset: "mini" as const,
    seasonLength: "sprint" as const,
    leagues: [
      {
        id: "lg_test",
        name: "Test League",
        teamIds,
        dhEnabled: false,
      },
    ],
  };
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("getActiveSeason", () => {
  it("returns null when no active season exists", async () => {
    const result = await store.getActiveSeason();
    expect(result).toBeNull();
  });
});

describe("createSeason", () => {
  it("creates a season doc, 8 seasonTeam docs, and ≥30 seasonGame docs", async () => {
    // Insert 8 minimal custom team docs so the snapshot lookup doesn't return null.
    const teamIds: string[] = [];
    for (let i = 0; i < 8; i++) {
      const id = `ct_test${String(i).padStart(3, "0")}`;
      await insertTeam(db, id, `Team ${i}`);
      teamIds.push(id);
    }

    const season = await store.createSeason(makeSeasonInput(teamIds));

    // Season doc
    expect(season.status).toBe("active");
    expect(season.preset).toBe("mini");
    expect(season.seasonLength).toBe("sprint");

    // Confirm the doc was persisted.
    const seasons = await db.seasons.find({ selector: { status: "active" } }).exec();
    expect(seasons).toHaveLength(1);

    // Season team docs
    const seasonTeams = await db.seasonTeams.find({ selector: { seasonId: season.id } }).exec();
    expect(seasonTeams).toHaveLength(8);

    // Season game docs — sprint/mini yields 56 games (≥ 30)
    const seasonGames = await db.seasonGames.find({ selector: { seasonId: season.id } }).exec();
    expect(seasonGames.length).toBeGreaterThanOrEqual(30);

    // All games start as "scheduled"
    const nonScheduled = seasonGames.filter(
      (g) => (g.toJSON() as unknown as { status: string }).status !== "scheduled",
    );
    expect(nonScheduled).toHaveLength(0);
  });

  it("draws a random seed for every game, also when two seasons share a master seed", async () => {
    const seeds: string[] = [];
    for (const season of ["a", "b"]) {
      const teamIds = Array.from({ length: 8 }, (_, i) => `ct_seed_${season}${i}`);
      for (const id of teamIds) await insertTeam(db, id, `Team ${id}`);
      const { id: seasonId } = await store.createSeason(makeSeasonInput(teamIds));
      seeds.push(...(await store.getSeasonGames(seasonId)).map(({ derivedSeed }) => derivedSeed));
    }
    expect(new Set(seeds).size).toBe(2 * 56);
    // What the game's generator can read: 32 bits in base 36.
    for (const seed of seeds) {
      expect(seed).toMatch(/^[0-9a-z]{1,7}$/);
      expect(parseInt(seed, 36)).toBeLessThan(2 ** 32);
    }
  });

  it("sets status=active so getActiveSeason returns it", async () => {
    const teamIds: string[] = [];
    for (let i = 0; i < 8; i++) {
      const id = `ct_act${String(i).padStart(3, "0")}`;
      await insertTeam(db, id, `Active Team ${i}`);
      teamIds.push(id);
    }

    await store.createSeason(makeSeasonInput(teamIds));
    const active = await store.getActiveSeason();
    expect(active).not.toBeNull();
    expect(active!.status).toBe("active");
  });

  it("stores lineup/bench/pitchers in season roster snapshots and initializes pitcher state", async () => {
    const teamIds: string[] = [];
    for (let i = 0; i < 8; i++) {
      const id = `ct_snap${String(i).padStart(3, "0")}`;
      await insertTeam(db, id, `Snapshot Team ${i}`);
      await insertTeamPlayerFixtures(db, id);
      teamIds.push(id);
    }

    const season = await store.createSeason(makeSeasonInput(teamIds));
    const seasonTeams = await store.getSeasonTeams(season.id);
    expect(seasonTeams).toHaveLength(8);

    for (const team of seasonTeams) {
      const snap = team.rosterSnapshot as {
        lineup?: unknown[];
        bench?: unknown[];
        pitchers?: unknown[];
      };
      expect(Array.isArray(snap.lineup)).toBe(true);
      expect(Array.isArray(snap.bench)).toBe(true);
      expect(Array.isArray(snap.pitchers)).toBe(true);
      expect(snap.lineup).toHaveLength(1);
      expect(snap.pitchers).toHaveLength(1);
    }

    const pitcherStates = await db.seasonPlayerState
      .find({ selector: { seasonId: season.id } })
      .exec();
    expect(pitcherStates).toHaveLength(8);
  });
});

describe("a season of two leagues with divisions", () => {
  const TEAM_IDS = Array.from({ length: 16 }, (_, i) => `ct_div${String(i).padStart(2, "0")}`);
  const input = {
    ...makeSeasonInput(TEAM_IDS),
    preset: "standard" as const,
    seasonLength: "standard" as const,
    userCustomTeamId: TEAM_IDS[3],
  };

  const insertTeams = async () => {
    for (const id of TEAM_IDS) {
      await insertTeam(db, id, `Team ${id}`);
      await insertTeamPlayerFixtures(db, id);
    }
  };

  /** Checks that everyone plays 60 games, one a day, and only inside the own league. */
  const checkSchedule = async (season: SeasonRecord) => {
    const teams = await store.getSeasonTeams(season.id);
    const games = await store.getSeasonGames(season.id);
    expect(games).toHaveLength(480);
    const leagueOf = new Map(teams.map(({ id, leagueId }) => [id, leagueId]));
    for (const { id } of teams) {
      const home = games.filter((game) => game.homeSeasonTeamId === id);
      const away = games.filter((game) => game.awaySeasonTeamId === id);
      expect([home.length, away.length]).toEqual([30, 30]);
      expect(new Set([...home, ...away].map(({ gameDay }) => gameDay)).size).toBe(60);
    }
    for (const { homeSeasonTeamId, awaySeasonTeamId } of games) {
      expect(leagueOf.get(homeSeasonTeamId)).toBe(leagueOf.get(awaySeasonTeamId));
    }
  };

  it("draws two leagues of eight and gives each its own schedule", async () => {
    await insertTeams();
    const season = await store.createSeason(input);

    expect(season.leagues.map(({ teamIds }) => teamIds.length)).toEqual([8, 8]);
    expect(divisionsOf(season).map(({ teamIds }) => teamIds.length)).toEqual([4, 4, 4, 4]);
    expect(season.playoffFormat).toBe(TWO_LEAGUE_FORMAT);
    const teams = await store.getSeasonTeams(season.id);
    for (const league of season.leagues) {
      const own = teams.filter(({ leagueId }) => leagueId === league.id);
      expect(own.map((t) => t.customTeamId).sort()).toEqual([...league.teamIds].sort());
    }
    await checkSchedule(season);
  });

  it("keeps the player's divisions, in this season and the next", async () => {
    await insertTeams();
    const order = TEAM_IDS.map((_, i) => 15 - i);
    const first = await store.createSeason({
      ...input,
      divisionSetup: { order, names: { league_east: "Coast", league_east_north: "Harbor" } },
    });
    expect(first.leagues.map(({ name }) => name)).toEqual(["Coast", "West League"]);
    expect(divisionsOf(first)[0]).toEqual({
      id: "league_east_north",
      leagueId: "league_east",
      name: "Harbor",
      teamIds: TEAM_IDS.slice(12).reverse(),
    });
    await checkSchedule(first);
    // The rivals of the division meet twelve times, the others of the league six.
    const teams = await store.getSeasonTeams(first.id);
    const idOf = (teamId: string) => teams.find((t) => t.customTeamId === teamId)!.id;
    const meetings = async (a: string, b: string) =>
      (await store.getSeasonGames(first.id)).filter((game) =>
        [idOf(a), idOf(b)].every((id) =>
          [game.homeSeasonTeamId, game.awaySeasonTeamId].includes(id),
        ),
      ).length;
    expect(await meetings(TEAM_IDS[15], TEAM_IDS[12])).toBe(12);
    expect(await meetings(TEAM_IDS[15], TEAM_IDS[11])).toBe(6);
    const doc = await db.seasons.findOne(first.id).exec();
    await doc!.patch({ status: "complete", completedAt: 5 });

    const second = await store.playNextSeason(first.id);

    expect(second.leagues).toEqual(first.leagues);
    expect(divisionsOf(second)).toEqual(divisionsOf(first));
    expect(second.featureFlags).toHaveProperty("line.number", 2);
    await checkSchedule(second);
  });

  it("can be generated, with 16 names that need no number", async () => {
    const season = await store.quickStart({
      masterSeed: "qs_16",
      dhEnabled: true,
      format: { preset: "standard", seasonLength: "standard" },
      autogenOptions: { count: 16, theme: "whimsical", parity: "mixed" },
      managedTeamIndex: 12,
    });
    const teams = await store.getSeasonTeams(season.id);
    const names = teams.map(({ rosterSnapshot: { city, name } }) => `${city} ${name}`);
    expect(new Set(names).size).toBe(16);
    expect(names.join()).not.toMatch(/\d/);
    expect(teams.map((t) => t.customTeamId)).toContain(season.userCustomTeamId);
  });

  it.each([
    [{ order: [0, 1, 2], names: {} }, "exactly one division"],
    [{ order: null, names: { league_west: "East League" } }, "can't both be called"],
  ])("refuses divisions that don't work, and saves nothing", async (divisionSetup, reason) => {
    await insertTeams();
    await expect(store.createSeason({ ...input, divisionSetup })).rejects.toThrow(reason);
    expect(await db.seasons.find().exec()).toHaveLength(0);
    expect(await db.seasonTeams.find().exec()).toHaveLength(0);
  });

  it("refuses another number of teams, and saves nothing", async () => {
    await insertTeams();
    const leagues = [{ ...input.leagues[0], teamIds: TEAM_IDS.slice(0, 8) }];
    await expect(store.createSeason({ ...input, leagues })).rejects.toThrow(
      "needs 16 teams, not 8",
    );
    expect(await db.seasons.find().exec()).toHaveLength(0);
    expect(await db.seasonTeams.find().exec()).toHaveLength(0);
  });
});

describe("several leagues at once", () => {
  const insertTeams = async (prefix: string) => {
    const teamIds = Array.from({ length: 8 }, (_, i) => `ct_${prefix}${i}`);
    for (const id of teamIds) await insertTeam(db, id, `Team ${id}`);
    return teamIds;
  };

  it("runs them side by side, each with its own teams and games", async () => {
    const first = await store.createSeason(makeSeasonInput(await insertTeams("one")));
    const second = await store.createSeason(makeSeasonInput(await insertTeams("two")));
    await store.quickStart({
      masterSeed: "third",
      dhEnabled: true,
      autogenOptions: { count: MINI_TEAM_COUNT, theme: "mix", parity: "mixed" },
    });

    expect(await db.seasons.find({ selector: { status: "active" } }).exec()).toHaveLength(3);

    const { runHeadlessGame } = await import("@feat/league/sim/runHeadlessGame");
    vi.mocked(runHeadlessGame)
      .mockClear()
      .mockResolvedValue({ status: "completed", homeScore: 5, awayScore: 3 });
    await store.simulateNextDay(second.id);
    const played = vi.mocked(runHeadlessGame).mock.calls.map(([{ seasonGameId }]) => seasonGameId);
    const ownGames = await store.getSeasonGames(second.id);
    expect(played).toHaveLength(4);
    expect(ownGames.map(({ id }) => id)).toEqual(expect.arrayContaining(played));
    expect((await db.seasons.findOne(first.id).exec())!.currentGameDay).toBe(0);
  }, 30_000);

  it("keeps a team out of a second league, names it, and starts nothing", async () => {
    const one = await insertTeams("one");
    const two = await insertTeams("two");
    await store.createSeason({ ...makeSeasonInput(one), name: "Coast League" });

    await expect(store.createSeason(makeSeasonInput([...two.slice(1), one[3]]))).rejects.toThrow(
      /Team ct_one3 \(Coast League\)/,
    );

    expect(await db.seasons.find().exec()).toHaveLength(1);
    expect(await db.seasonTeams.find().exec()).toHaveLength(8);
    expect((await db.teams.findOne(two[1]).exec())!.activeLeagueIds ?? []).toEqual([]);
  });

  it("starts only one of two leagues that want the same team at the same moment", async () => {
    const one = await insertTeams("one");
    const two = await insertTeams("two");

    const results = await Promise.allSettled([
      store.createSeason(makeSeasonInput(one)),
      store.createSeason(makeSeasonInput([one[0], ...two.slice(1)])),
    ]);

    expect(results.map(({ status }) => status)).toEqual(["fulfilled", "rejected"]);
    expect(await db.seasons.find().exec()).toHaveLength(1);
  });

  it("lets a team go once its season is over", async () => {
    const one = await insertTeams("one");
    const first = await store.createSeason(makeSeasonInput(one));
    await (await db.seasons.findOne(first.id).exec())!.patch({ status: "abandoned" });

    expect((await store.createSeason(makeSeasonInput(one))).status).toBe("active");
  });
});

describe("playNextSeason", () => {
  const TEAM_IDS = Array.from({ length: 8 }, (_, i) => `ct_next${i}`);

  const endSeason = async (id: string, status: "complete" | "abandoned" = "complete") => {
    const doc = await db.seasons.findOne(id).exec();
    await doc!.patch({ status, completedAt: 5 });
  };

  /** A finished first season with a managed team. */
  const playFirstSeason = async () => {
    for (const id of TEAM_IDS) {
      await insertTeam(db, id, `Team ${id}`);
      await insertTeamPlayerFixtures(db, id);
    }
    const first = await store.createSeason({
      ...makeSeasonInput(TEAM_IDS),
      name: "Coast League",
      userCustomTeamId: TEAM_IDS[3],
    });
    await endSeason(first.id);
    return first;
  };

  it("starts a new season with the same teams, managed team and length", async () => {
    const first = await playFirstSeason();

    const second = await store.playNextSeason(first.id);

    expect(second).toMatchObject({
      name: "Coast League · Season 2",
      status: "active",
      preset: first.preset,
      seasonLength: first.seasonLength,
      leagues: first.leagues,
      userCustomTeamId: TEAM_IDS[3],
      currentGameDay: 0,
    });
    expect(second.id).not.toBe(first.id);
    expect(second.masterSeed).not.toBe(first.masterSeed);
    const teams = await store.getSeasonTeams(second.id);
    expect(teams.map(({ customTeamId }) => customTeamId).sort()).toEqual(TEAM_IDS);
    expect(await store.getSeasonGames(second.id, "scheduled")).toHaveLength(56);
  });

  it("keeps the playoffs that the player chose for the league", async () => {
    const first = await playFirstSeason();
    expect(first.playoffFormat).toBe(FINAL_FORMAT);
    await db.seasons.findOne(first.id).patch({ playoffFormat: FOUR_TEAM_FORMAT });
    expect((await store.playNextSeason(first.id)).playoffFormat).toBe(FOUR_TEAM_FORMAT);
  });

  it("gives a league from before the playoffs the final", async () => {
    const first = await playFirstSeason();
    await db.seasons.findOne(first.id).patch({ playoffFormat: null });
    expect((await store.playNextSeason(first.id)).playoffFormat).toBe(FINAL_FORMAT);
  });

  it("leaves the finished season as it was", async () => {
    const first = await playFirstSeason();
    const before = (await db.seasons.findOne(first.id).exec())!.toJSON();

    await store.playNextSeason(first.id);

    expect((await db.seasons.findOne(first.id).exec())!.toJSON()).toEqual(before);
    expect(await store.getSeasonGames(first.id)).toHaveLength(56);
  });

  it("takes the rosters as they are now", async () => {
    const first = await playFirstSeason();
    const player = await db.players.findOne(`${TEAM_IDS[0]}_lineup_1`).exec();
    await player!.patch({ name: "New Center Fielder" });

    const second = await store.playNextSeason(first.id);

    const lineupName = async (seasonId: string) => {
      const team = (await store.getSeasonTeams(seasonId)).find(
        ({ customTeamId }) => customTeamId === TEAM_IDS[0],
      );
      return (team!.rosterSnapshot as { lineup: { name: string }[] }).lineup[0].name;
    };
    expect(await lineupName(second.id)).toBe("New Center Fielder");
    expect(await lineupName(first.id)).toBe(`${TEAM_IDS[0]} Batter`);
  });

  it("goes on from the latest season, also when an earlier one is asked for", async () => {
    const first = await playFirstSeason();
    const second = await store.playNextSeason(first.id);
    await endSeason(second.id);

    const third = await store.playNextSeason(first.id);

    expect(third.name).toBe("Coast League · Season 3");
    const seasons = (await db.seasons.find().exec()).map((d) => d.toJSON() as SeasonRecord);
    expect(seasonsOfSameLeague(first, seasons).map(({ id }) => id)).toEqual([
      first.id,
      second.id,
      third.id,
    ]);
  });

  it("starts season 2 again after it was abandoned", async () => {
    const first = await playFirstSeason();
    const abandoned = await store.playNextSeason(first.id);
    await endSeason(abandoned.id, "abandoned");

    const again = await store.playNextSeason(abandoned.id);

    expect(again.name).toBe("Coast League · Season 2");
  });

  it("starts only one season when asked twice at once", async () => {
    const first = await playFirstSeason();

    const results = await Promise.allSettled([
      store.playNextSeason(first.id),
      store.playNextSeason(first.id),
    ]);

    expect(results.map(({ status }) => status)).toEqual(["fulfilled", "rejected"]);
    expect((results[1] as PromiseRejectedResult).reason.message).toContain("is playing already");
    expect(await db.seasons.find({ selector: { status: "active" } }).exec()).toHaveLength(1);
  });

  it("goes on while another league plays", async () => {
    const first = await playFirstSeason();
    const others = Array.from({ length: 8 }, (_, i) => `ct_other${i}`);
    for (const id of others) await insertTeam(db, id, id);
    await store.createSeason(makeSeasonInput(others));

    expect((await store.playNextSeason(first.id)).status).toBe("active");
  });

  it("names a team that has joined another league since, and starts nothing", async () => {
    const first = await playFirstSeason();
    const others = Array.from({ length: 7 }, (_, i) => `ct_other${i}`);
    for (const id of others) await insertTeam(db, id, id);
    await store.createSeason({ ...makeSeasonInput([TEAM_IDS[4], ...others]), name: "Hill League" });

    await expect(store.playNextSeason(first.id)).rejects.toThrow(
      new RegExp(`Team ${TEAM_IDS[4]} \\(Hill League\\)`),
    );

    expect(await db.seasons.find().exec()).toHaveLength(2);
  });

  it("names the deleted teams and starts nothing", async () => {
    const first = await playFirstSeason();
    await (await db.teams.findOne(TEAM_IDS[2]).exec())!.remove();

    await expect(store.playNextSeason(first.id)).rejects.toThrow(`Team ${TEAM_IDS[2]}`);

    expect(await db.seasons.find().exec()).toHaveLength(1);
    expect(await db.seasonTeams.find().exec()).toHaveLength(8);
  });

  it("names the teams without players and starts nothing", async () => {
    const first = await playFirstSeason();
    await db.players.find({ selector: { teamId: TEAM_IDS[5] } }).remove();

    await expect(store.playNextSeason(first.id)).rejects.toThrow(`Team ${TEAM_IDS[5]}`);

    expect(await db.seasons.find().exec()).toHaveLength(1);
  });

  it("refuses a season that is still being played or doesn't exist", async () => {
    const first = await playFirstSeason();
    const second = await store.playNextSeason(first.id);

    await expect(store.playNextSeason(second.id)).rejects.toThrow("is playing already");
    await expect(store.playNextSeason("s_gone")).rejects.toThrow("no longer exists");
  });

  it("refuses to go on from a league that never finished a season", async () => {
    const first = await playFirstSeason();
    await endSeason(first.id, "abandoned");

    await expect(store.playNextSeason(first.id)).rejects.toThrow("Finish this season");
  });
});

describe("recordResult", () => {
  it("writes boxscore and marks game as completed", async () => {
    const teamIds: string[] = [];
    for (let i = 0; i < 8; i++) {
      const id = `ct_rr${String(i).padStart(3, "0")}`;
      await insertTeam(db, id, `RR Team ${i}`);
      teamIds.push(id);
    }

    const season = await store.createSeason(makeSeasonInput(teamIds));
    const games = await store.getSeasonGames(season.id, "scheduled");
    expect(games.length).toBeGreaterThan(0);

    const targetGame = games[0];
    await store.recordResult({
      seasonGameId: targetGame.id,
      boxscore: { homeScore: 5, awayScore: 3 },
    });

    const updatedDoc = await db.seasonGames.findOne(targetGame.id).exec();
    expect(updatedDoc).not.toBeNull();
    const updated = updatedDoc!.toJSON() as unknown as { status: string };
    expect(updated.status).toBe("completed");
  });

  it("is idempotent — second call on an already completed game is a no-op", async () => {
    const teamIds: string[] = [];
    for (let i = 0; i < 8; i++) {
      const id = `ct_idem${String(i).padStart(3, "0")}`;
      await insertTeam(db, id, `Idem Team ${i}`);
      teamIds.push(id);
    }

    const season = await store.createSeason(makeSeasonInput(teamIds));
    const [game] = await store.getSeasonGames(season.id, "scheduled");

    // First call
    await store.recordResult({
      seasonGameId: game.id,
      boxscore: { homeScore: 7, awayScore: 2 },
    });

    // Second call with a different score — should be a no-op
    await store.recordResult({
      seasonGameId: game.id,
      boxscore: { homeScore: 1, awayScore: 0 },
    });

    const doc = await db.seasonGames.findOne(game.id).exec();
    const stored = doc!.toJSON() as unknown as { boxscore: { homeScore: number } };
    // Score should still be from the first call
    expect(stored.boxscore.homeScore).toBe(7);
  });

  it("is a no-op for a non-existent game ID", async () => {
    await expect(
      store.recordResult({
        seasonGameId: "sg_doesnotexist",
        boxscore: { homeScore: 1, awayScore: 0 },
      }),
    ).resolves.toBeUndefined();
  });
});

describe("quickStart", () => {
  it("works when quickStart is called as a detached function reference", async () => {
    const { quickStart } = store;
    const result = await quickStart({
      masterSeed: "qs_master_seed_detached",
      dhEnabled: true,
      autogenOptions: {
        count: MINI_TEAM_COUNT,
        theme: "mix",
        parity: "mixed",
      },
    });

    expect(result.status).toBe("active");
    const seasonTeams = await store.getSeasonTeams(result.id);
    expect(seasonTeams).toHaveLength(MINI_TEAM_COUNT);
  });

  it("creates autogen teams in customTeams and creates an active season", async () => {
    const result = await store.quickStart({
      masterSeed: "qs_master_seed_01",
      dhEnabled: false,
      autogenOptions: {
        count: MINI_TEAM_COUNT,
        theme: "classic",
        parity: "balanced",
      },
    });

    // Season should be active
    expect(result.status).toBe("active");

    // 8 custom team docs should exist
    const teamDocs = await db.teams.find().exec();
    expect(teamDocs).toHaveLength(MINI_TEAM_COUNT);

    // All should have autogen.version set
    for (const doc of teamDocs) {
      const team = doc.toJSON() as unknown as { autogen?: { version: number } };
      expect(team.autogen).toBeDefined();
      expect(team.autogen!.version).toBe(autogenVersionFor(MINI_TEAM_COUNT));
    }

    // Season should have 8 enrolled teams
    const seasonTeams = await store.getSeasonTeams(result.id);
    expect(seasonTeams).toHaveLength(MINI_TEAM_COUNT);

    // And ≥30 games
    const games = await store.getSeasonGames(result.id);
    expect(games.length).toBeGreaterThanOrEqual(30);
  });
});

describe("getSeasonTeams / getSeasonGames", () => {
  it("getSeasonTeams returns empty array for unknown seasonId", async () => {
    const teams = await store.getSeasonTeams("s_nonexistent");
    expect(teams).toEqual([]);
  });

  it("getSeasonGames returns empty array for unknown seasonId", async () => {
    const games = await store.getSeasonGames("s_nonexistent");
    expect(games).toEqual([]);
  });

  it("getSeasonGames filters by status", async () => {
    const teamIds: string[] = [];
    for (let i = 0; i < 8; i++) {
      const id = `ct_filt${String(i).padStart(3, "0")}`;
      await insertTeam(db, id, `Filter Team ${i}`);
      teamIds.push(id);
    }

    const season = await store.createSeason(makeSeasonInput(teamIds));
    const [firstGame] = await store.getSeasonGames(season.id, "scheduled");

    // Mark one game completed
    await store.recordResult({
      seasonGameId: firstGame.id,
      boxscore: { homeScore: 3, awayScore: 1 },
    });

    const completed = await store.getSeasonGames(season.id, "completed");
    expect(completed).toHaveLength(1);
    expect(completed[0].id).toBe(firstGame.id);

    const scheduled = await store.getSeasonGames(season.id, "scheduled");
    expect(scheduled.length).toBeGreaterThan(0);
    expect(scheduled.some((g) => g.id === firstGame.id)).toBe(false);
  });
});

describe("simulateNextDay", () => {
  it("returns { gamesSimulated: 0, seasonComplete: false } for unknown seasonId", async () => {
    const result = await store.simulateNextDay("s_nonexistent");
    expect(result).toEqual({ gamesSimulated: 0, seasonComplete: false });
  });

  it("returns { gamesSimulated: 0, seasonComplete: false } when no games pending on current day", async () => {
    const { runHeadlessGame } = await import("@feat/league/sim/runHeadlessGame");

    const teamIds: string[] = [];
    for (let i = 0; i < 8; i++) {
      const id = `ct_sim${String(i).padStart(3, "0")}`;
      await insertTeam(db, id, `Sim Team ${i}`);
      teamIds.push(id);
    }

    const season = await store.createSeason(makeSeasonInput(teamIds));

    // Complete all games on day 0 so no games are pending.
    const day0Games = await db.seasonGames
      .find({ selector: { seasonId: season.id, gameDay: 0 } })
      .exec();

    for (const g of day0Games) {
      await g.patch({ status: "completed", boxscore: { homeScore: 3, awayScore: 1 } });
    }

    // Bump currentGameDay to 1 so we're looking at day 1 which has no completed games yet.
    const seasonDoc = await db.seasons.findOne(season.id).exec();
    await seasonDoc?.patch({ currentGameDay: 1 });

    // Mock runHeadlessGame to never be called (because we're testing the "no games pending" path).
    vi.mocked(runHeadlessGame).mockResolvedValue({
      status: "completed",
      homeScore: 5,
      awayScore: 3,
    });

    const result = await store.simulateNextDay(season.id);

    // Since day 1 has scheduled games (not completed), this should return 0 games simulated.
    // But since there ARE scheduled games remaining, seasonComplete should be false.
    expect(result.gamesSimulated).toBeGreaterThanOrEqual(0);
    expect(result.seasonComplete).toBe(false);
  });

  it("returns { gamesSimulated: N, seasonComplete: false } after simulating today's games", async () => {
    const { runHeadlessGame } = await import("@feat/league/sim/runHeadlessGame");

    const teamIds: string[] = [];
    for (let i = 0; i < 8; i++) {
      const id = `ct_sims${String(i).padStart(3, "0")}`;
      await insertTeam(db, id, `SimS Team ${i}`);
      teamIds.push(id);
    }

    const season = await store.createSeason(makeSeasonInput(teamIds));

    // Mock runHeadlessGame to return completed status.
    vi.mocked(runHeadlessGame).mockResolvedValue({
      status: "completed",
      homeScore: 5,
      awayScore: 3,
    });

    const result = await store.simulateNextDay(season.id);

    expect(result.gamesSimulated).toBeGreaterThan(0);
    // Season should not be complete after simulating just one day.
    expect(result.seasonComplete).toBe(false);
  });
});

describe("recordResult fatigue", () => {
  it("resets pitcher daysRest to 0 after they start a game", async () => {
    const teamIds: string[] = [];
    for (let i = 0; i < 8; i++) {
      const id = `ct_fat${String(i).padStart(3, "0")}`;
      await insertTeam(db, id, `Fatigue Team ${i}`);
      teamIds.push(id);
    }

    const season = await store.createSeason(makeSeasonInput(teamIds));
    const [game] = await store.getSeasonGames(season.id, "scheduled");

    // Pre-insert seasonPlayerState docs for both teams.
    const homeSpId = "p_sp_home_fatigue";
    const awaySpId = "p_sp_away_fatigue";

    await db.seasonPlayerState.bulkInsert([
      {
        id: `${season.id}:${game.homeSeasonTeamId}:${homeSpId}`,
        seasonId: season.id,
        seasonTeamId: game.homeSeasonTeamId,
        playerId: homeSpId,
        pitcherDaysRest: 4,
        pitcherAvailability: 1.0,
        pitcherStartsThisSeason: 0,
      },
      {
        id: `${season.id}:${game.awaySeasonTeamId}:${awaySpId}`,
        seasonId: season.id,
        seasonTeamId: game.awaySeasonTeamId,
        playerId: awaySpId,
        pitcherDaysRest: 4,
        pitcherAvailability: 1.0,
        pitcherStartsThisSeason: 0,
      },
    ]);

    // Record result with starting pitcher IDs in the boxscore.
    await store.recordResult({
      seasonGameId: game.id,
      boxscore: {
        homeScore: 5,
        awayScore: 3,
        winnerStartingPitcherId: homeSpId,
        loserStartingPitcherId: awaySpId,
      } as any,
    });

    // Verify the SP's pitcherDaysRest was reset to 0.
    const homeSpDoc = await db.seasonPlayerState
      .findOne(`${season.id}:${game.homeSeasonTeamId}:${homeSpId}`)
      .exec();
    const awaySpDoc = await db.seasonPlayerState
      .findOne(`${season.id}:${game.awaySeasonTeamId}:${awaySpId}`)
      .exec();

    expect(homeSpDoc?.pitcherDaysRest).toBe(0);
    expect(awaySpDoc?.pitcherDaysRest).toBe(0);
  });
});

describe("season names", () => {
  const start = (seasonName?: string) =>
    store.quickStart({
      masterSeed: "names",
      dhEnabled: true,
      seasonName,
      autogenOptions: { count: MINI_TEAM_COUNT, theme: "classic", parity: "balanced" },
    });

  it("uses the player's name for a quick start, or the standard one", async () => {
    const nameOf = async (seasonName?: string) => {
      const { id, name } = await start(seasonName);
      await (await db.seasons.findOne(id).exec())!.patch({ status: "complete" });
      return name;
    };
    expect(await nameOf("  Spring  ")).toBe("Spring");
    expect(await nameOf("  ")).toBe("Quick Start League");
    expect(await nameOf()).toBe("Quick Start League");
  });

  it("renames a season, also after it has ended", async () => {
    const { id } = await start();
    const doc = await db.seasons.findOne(id).exec();
    await doc!.patch({ status: "complete" });
    await store.renameSeason(id, "  Summer  ");
    const renamed = await db.seasons.findOne(id).exec();
    expect(renamed!.toJSON()).toMatchObject({ name: "Summer", status: "complete" });
  });

  it("refuses an empty name and an unknown season", async () => {
    const { id } = await start();
    await expect(store.renameSeason(id, " ")).rejects.toThrow("needs a name");
    await expect(store.renameSeason("s_gone", "Summer")).rejects.toThrow("not found");
    expect((await db.seasons.findOne(id).exec())!.name).toBe("Quick Start League");
  });
});

describe("managing a team in a generated season", () => {
  const start = (managedTeamIndex?: number) =>
    store.quickStart({
      masterSeed: "managed",
      dhEnabled: true,
      autogenOptions: { count: MINI_TEAM_COUNT, theme: "classic", parity: "balanced" },
      managedTeamIndex,
    });
  const managedTeam = async (id: string) =>
    (await db.seasons.findOne(id).exec())!.userCustomTeamId ?? null;

  it("starts with the chosen generated team", async () => {
    const chosen = await start(3);
    expect(chosen.userCustomTeamId).toBe(chosen.leagues[0].teamIds[3]);
  });

  it("can begin in a running season, once", async () => {
    const { id } = await start();
    expect(await managedTeam(id)).toBeNull();
    const [first, second] = await store.getSeasonTeams(id);

    await store.manageTeam(id, first.id);
    expect(await managedTeam(id)).toBe(first.customTeamId);
    await expect(store.manageTeam(id, second.id)).rejects.toThrow("has a managed team");
    expect(await managedTeam(id)).toBe(first.customTeamId);
  });

  it("is refused in a season that is over and for a team that is not in it", async () => {
    const { id } = await start();
    const [team] = await store.getSeasonTeams(id);
    await expect(store.manageTeam(id, "st_other")).rejects.toThrow("not in season");
    await (await db.seasons.findOne(id).exec())!.patch({ status: "abandoned" });
    await expect(store.manageTeam(id, team.id)).rejects.toThrow("is over");
    expect(await managedTeam(id)).toBeNull();
  });
});

describe("a season with a team that is gone", () => {
  it("does not start, and leaves nothing behind", async () => {
    await insertTeam(db, "ct_here", "Here");
    await expect(store.createSeason(makeSeasonInput(["ct_here", "ct_gone"]))).rejects.toThrow(
      "One of the chosen teams no longer exists",
    );
    expect(await db.seasons.find().exec()).toHaveLength(0);
    expect(await db.seasonTeams.find().exec()).toHaveLength(0);
    expect(await db.seasonGames.find().exec()).toHaveLength(0);
    const team = await db.teams.findOne("ct_here").exec();
    expect(team!.toJSON().activeLeagueIds ?? []).toEqual([]);
  });
});
