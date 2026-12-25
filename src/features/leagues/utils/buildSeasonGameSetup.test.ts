/**
 * Unit tests for buildSeasonGameSetup.
 *
 * Uses fake-indexeddb + in-memory RxDB storage to verify the utility correctly
 * loads team docs, populates rosters, re-initialises the PRNG, and returns a
 * well-formed ExhibitionGameSetup.
 */
import "fake-indexeddb/auto";

import {
  BODY_WEIGHT_RULESET,
  CURRENT_RULESET_VERSION,
  MEASUREMENT_EFFECTS_RULESET,
  parseLook,
  scheduledTimeOfDay,
} from "@blipit/league";
import { customTeamToGameId } from "@feat/customTeams/adapters/customTeamAdapter";
import { makeCustomTeamStore } from "@feat/customTeams/storage/customTeamStore";
import { buildSetTeamsPayload } from "@feat/gameplay/utils/buildSetTeamsPayload";
import { makeLeagueStore } from "@feat/league/storage/leagueStore";
import type { SeasonGameRecord, SeasonTeamRecord } from "@feat/league/storage/types";
import { defaultPlayerWeightLb, KG_PER_POUND } from "@shared/utils/playerMeasurements";
import { getRxStorageMemory } from "rxdb/plugins/storage-memory";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { BallgameDb } from "@storage/db";
import { makePlayer } from "@test/helpers/customTeams";
import { createTestDb } from "@test/helpers/db";
import { startNewEngineGame } from "@test/helpers/newEngine";

import { buildSeasonGameSetup } from "./buildSeasonGameSetup";

vi.mock("@shared/utils/rng", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@shared/utils/rng")>()),
  reinitSeed: vi.fn(),
}));

import { reinitSeed } from "@shared/utils/rng";

let db: BallgameDb;
let homeCustomTeamId: string;
let awayCustomTeamId: string;

const makeSeasonTeamRecord = (
  id: string,
  seasonId: string,
  customTeamId: string,
): SeasonTeamRecord => ({
  id,
  seasonId,
  leagueId: "league-1",
  customTeamId,
  rosterSnapshot: { name: "TestTeam", city: "" } as Record<string, unknown>,
  wins: 0,
  losses: 0,
  ties: 0,
  runDifferential: 0,
});

const makeSeasonGameRecord = (
  homeSeasonTeamId: string,
  awaySeasonTeamId: string,
): SeasonGameRecord => ({
  id: "game-1",
  seasonId: "season-1",
  gameDay: 0,
  homeSeasonTeamId,
  awaySeasonTeamId,
  seriesId: "series-1",
  status: "scheduled",
  derivedSeed: "test-seed-42",
  boxscore: null,
  completedAt: null,
  claimedBy: null,
});

beforeEach(async () => {
  vi.clearAllMocks();
  db = await createTestDb(getRxStorageMemory());

  const store = makeCustomTeamStore(() => Promise.resolve(db));

  homeCustomTeamId = await store.createCustomTeam({
    name: "Home Team",
    city: "Springfield",
    roster: {
      lineup: [
        makePlayer({ name: "H1" }),
        makePlayer({ name: "H2" }),
        makePlayer({ name: "H3" }),
        makePlayer({ name: "H4" }),
        makePlayer({ name: "H5" }),
        makePlayer({ name: "H6" }),
        makePlayer({ name: "H7" }),
        makePlayer({ name: "H8" }),
        makePlayer({ name: "H9" }),
      ],
      bench: [makePlayer({ name: "HB1" })],
      pitchers: [
        makePlayer({
          name: "HP1",
          role: "pitcher",
          pitching: { velocity: 55, control: 55, movement: 50, stamina: 70 },
        }),
      ],
    },
  });

  awayCustomTeamId = await store.createCustomTeam({
    name: "Away Team",
    city: "Shelbyville",
    roster: {
      lineup: [
        makePlayer({ name: "A1" }),
        makePlayer({ name: "A2" }),
        makePlayer({ name: "A3" }),
        makePlayer({ name: "A4" }),
        makePlayer({ name: "A5" }),
        makePlayer({ name: "A6" }),
        makePlayer({ name: "A7" }),
        makePlayer({ name: "A8" }),
        makePlayer({ name: "A9" }),
      ],
      bench: [],
      pitchers: [makePlayer({ name: "AP1", role: "pitcher" })],
    },
  });
});

afterEach(async () => {
  await db.close();
});

describe("buildSeasonGameSetup", () => {
  it("returns a setup with correct homeTeam and awayTeam IDs", async () => {
    const homeSeasonTeam = makeSeasonTeamRecord("st-home", "season-1", homeCustomTeamId);
    const awaySeasonTeam = makeSeasonTeamRecord("st-away", "season-1", awayCustomTeamId);
    const game = makeSeasonGameRecord("st-home", "st-away");

    const setup = await buildSeasonGameSetup(db, game, homeSeasonTeam, awaySeasonTeam, null);

    expect(setup.homeTeam).toBe(homeCustomTeamId);
    expect(setup.awayTeam).toBe(awayCustomTeamId);
  });

  it("populates homeTeamLabel and awayTeamLabel from city + name", async () => {
    const homeSeasonTeam = makeSeasonTeamRecord("st-home", "season-1", homeCustomTeamId);
    const awaySeasonTeam = makeSeasonTeamRecord("st-away", "season-1", awayCustomTeamId);
    const game = makeSeasonGameRecord("st-home", "st-away");

    const setup = await buildSeasonGameSetup(db, game, homeSeasonTeam, awaySeasonTeam, null);

    expect(setup.homeTeamLabel).toBe("Springfield Home Team");
    expect(setup.awayTeamLabel).toBe("Shelbyville Away Team");
  });

  it("passes managedTeam through to setup", async () => {
    const homeSeasonTeam = makeSeasonTeamRecord("st-home", "season-1", homeCustomTeamId);
    const awaySeasonTeam = makeSeasonTeamRecord("st-away", "season-1", awayCustomTeamId);
    const game = makeSeasonGameRecord("st-home", "st-away");

    const watchSetup = await buildSeasonGameSetup(db, game, homeSeasonTeam, awaySeasonTeam, null);
    expect(watchSetup.managedTeam).toBeNull();

    const playHomeSetup = await buildSeasonGameSetup(db, game, homeSeasonTeam, awaySeasonTeam, 1);
    expect(playHomeSetup.managedTeam).toBe(1);

    const playAwaySetup = await buildSeasonGameSetup(db, game, homeSeasonTeam, awaySeasonTeam, 0);
    expect(playAwaySetup.managedTeam).toBe(0);
  });

  it("returns the game derivedSeed in the setup (reinitSeed called by GameInner, not here)", async () => {
    const homeSeasonTeam = makeSeasonTeamRecord("st-home", "season-1", homeCustomTeamId);
    const awaySeasonTeam = makeSeasonTeamRecord("st-away", "season-1", awayCustomTeamId);
    const game = makeSeasonGameRecord("st-home", "st-away");

    const setup = await buildSeasonGameSetup(db, game, homeSeasonTeam, awaySeasonTeam, null);

    expect(setup.seed).toBe("test-seed-42");
    // buildSeasonGameSetup must NOT call reinitSeed — GameInner owns PRNG seeding.
    expect(reinitSeed).not.toHaveBeenCalled();
  });

  it.each(["game-1", "season-1:semi1:1", "season-1:final:3"])(
    "plays %s at its time on the schedule, whoever manages and whatever was chosen elsewhere",
    async (id) => {
      const home = makeSeasonTeamRecord("st-home", "season-1", homeCustomTeamId);
      const away = makeSeasonTeamRecord("st-away", "season-1", awayCustomTeamId);
      const game = { ...makeSeasonGameRecord("st-home", "st-away"), id };
      const onSchedule = scheduledTimeOfDay(game.derivedSeed);
      try {
        for (const chosen of ["day", "sunset", "night"]) {
          localStorage.setItem("exhibitionTimeOfDay", JSON.stringify(chosen));
          localStorage.setItem("broadcastSettings", JSON.stringify({ timeOfDay: chosen }));
          for (const managedTeam of [null, 0, 1] as const) {
            const setup = await buildSeasonGameSetup(db, game, home, away, managedTeam);
            expect(setup.timeOfDay).toBe(onSchedule);
            expect(buildSetTeamsPayload(setup).timeOfDay).toBe(onSchedule);
          }
        }
      } finally {
        localStorage.clear();
      }
    },
  );

  it("sets disableSave: true so league games do not create general-purpose save slots", async () => {
    const homeSeasonTeam = makeSeasonTeamRecord("st-home", "season-1", homeCustomTeamId);
    const awaySeasonTeam = makeSeasonTeamRecord("st-away", "season-1", awayCustomTeamId);
    const game = makeSeasonGameRecord("st-home", "st-away");

    const setup = await buildSeasonGameSetup(db, game, homeSeasonTeam, awaySeasonTeam, null);

    expect(setup.disableSave).toBe(true);
  });

  it("includes playerOverrides with lineup orders matching roster", async () => {
    const homeSeasonTeam = makeSeasonTeamRecord("st-home", "season-1", homeCustomTeamId);
    const awaySeasonTeam = makeSeasonTeamRecord("st-away", "season-1", awayCustomTeamId);
    const game = makeSeasonGameRecord("st-home", "st-away");

    const setup = await buildSeasonGameSetup(db, game, homeSeasonTeam, awaySeasonTeam, null);

    expect(setup.playerOverrides.homeOrder).toHaveLength(9);
    expect(setup.playerOverrides.awayOrder).toHaveLength(9);
    expect(setup.playerOverrides.homePitchers).toHaveLength(1);
    expect(setup.playerOverrides.awayPitchers).toHaveLength(1);
  });

  it.each([
    { version: MEASUREMENT_EFFECTS_RULESET - 1, measurementsApply: false },
    { version: MEASUREMENT_EFFECTS_RULESET, measurementsApply: true },
  ])(
    "keeps measurement effects consistent with season ruleset $version",
    async ({ version, measurementsApply }) => {
      await db.seasons.insert({
        id: "season-1",
        name: "Spring",
        status: "active",
        createdAt: 1,
        completedAt: null,
        preset: "mini",
        seasonLength: "sprint",
        masterSeed: "seed",
        leagues: [],
        currentGameDay: 0,
        rulesetVersion: version,
        userCustomTeamId: null,
      });
      const home = makeSeasonTeamRecord("st-home", "season-1", homeCustomTeamId);
      const away = makeSeasonTeamRecord("st-away", "season-1", awayCustomTeamId);
      const setup = await buildSeasonGameSetup(
        db,
        makeSeasonGameRecord(home.id, away.id),
        home,
        away,
        null,
      );
      const store = makeCustomTeamStore(() => Promise.resolve(db));

      for (const [teamId, overrides] of [
        [homeCustomTeamId, setup.playerOverrides.home],
        [awayCustomTeamId, setup.playerOverrides.away],
      ] as const) {
        const team = (await store.getCustomTeam(teamId))!;
        for (const player of [team.roster.lineup[0], team.roster.pitchers[0]]) {
          const physical = overrides[player.id].physical;
          if (measurementsApply) {
            const look = parseLook(player.look)!;
            expect(physical).toEqual({
              heightCm: look.height,
              weightKg: expect.any(Number),
            });
            if (version < BODY_WEIGHT_RULESET) {
              expect(physical!.weightKg).toBe(defaultPlayerWeightLb(look.height) * KG_PER_POUND);
            }
          } else {
            expect(physical).toBeUndefined();
          }
        }
      }
    },
  );

  it("uses original weights from version-4 enrollment snapshots", async () => {
    await db.seasons.insert({
      id: "season-1",
      name: "Spring",
      status: "active",
      createdAt: 1,
      completedAt: null,
      preset: "mini",
      seasonLength: "sprint",
      masterSeed: "seed",
      leagues: [],
      currentGameDay: 0,
      rulesetVersion: MEASUREMENT_EFFECTS_RULESET,
      userCustomTeamId: null,
    });
    const store = makeCustomTeamStore(() => Promise.resolve(db));
    const records = await Promise.all(
      [homeCustomTeamId, awayCustomTeamId].map(async (teamId, index) => {
        const team = (await store.getCustomTeam(teamId))!;
        const lineup = team.roster.lineup.map((player) => ({
          ...player,
          look: { height: 183 },
        }));
        const pitchers = team.roster.pitchers.map((player) => ({
          ...player,
          look: { height: 183, weightKg: 100 },
        }));
        return {
          ...makeSeasonTeamRecord(`st-${index}`, "season-1", teamId),
          rosterSnapshot: { ...team, lineup, pitchers },
        };
      }),
    );
    const [home, away] = records;
    const setup = await buildSeasonGameSetup(
      db,
      makeSeasonGameRecord(home.id, away.id),
      home,
      away,
      null,
    );
    for (const [record, side] of [
      [home, "home"],
      [away, "away"],
    ] as const) {
      const { lineup, pitchers } = record.rosterSnapshot;
      expect(setup.playerOverrides[side][lineup[0].id].physical).toEqual({
        heightCm: 183,
        weightKg: defaultPlayerWeightLb(183) * KG_PER_POUND,
      });
      expect(setup.playerOverrides[side][pitchers[0].id].physical).toEqual({
        heightCm: 183,
        weightKg: 100,
      });
    }
  });

  it("freezes body-derived measurements at enrollment and excludes them in older rules", async () => {
    const teamStore = makeCustomTeamStore(() => Promise.resolve(db));
    const sample = (await teamStore.getCustomTeam(homeCustomTeamId))!;
    const look = {
      ...parseLook(sample.roster.lineup[0].look)!,
      height: 200,
      bulk: 1,
      softness: 0.8,
      weightKg: 115,
    };
    const positions = ["C", "1B", "2B", "3B", "SS", "LF", "CF", "RF", "DH"] as const;
    const additionalTeamIds = await Promise.all(
      Array.from({ length: 8 }, (_, teamIndex) =>
        teamStore.createCustomTeam({
          name: `League Team ${teamIndex}`,
          roster: {
            lineup: positions.map((position, playerIndex) =>
              makePlayer({ name: `Batter ${teamIndex}-${playerIndex}`, position, look }),
            ),
            bench: [],
            pitchers: [makePlayer({ name: `Pitcher ${teamIndex}`, role: "pitcher", look })],
          },
        }),
      ),
    );
    const leagueStore = makeLeagueStore(() => Promise.resolve(db));
    const season = await leagueStore.createSeason({
      name: "Measurement Season",
      masterSeed: "measurement-season-seed",
      preset: "mini",
      seasonLength: "sprint",
      leagues: [
        {
          id: "league-1",
          name: "Test League",
          teamIds: additionalTeamIds,
          dhEnabled: false,
        },
      ],
    });
    expect(season.rulesetVersion).toBe(CURRENT_RULESET_VERSION);

    const seasonTeams = await leagueStore.getSeasonTeams(season.id);
    const game = (await leagueStore.getSeasonGames(season.id))[0];
    const home = seasonTeams.find(({ id }) => id === game.homeSeasonTeamId)!;
    const away = seasonTeams.find(({ id }) => id === game.awaySeasonTeamId)!;
    const setup = await buildSeasonGameSetup(db, game, home, away, null);
    expect(setup.disableSave).toBe(true);

    for (const [seasonTeam, side] of [
      [home, "home"],
      [away, "away"],
    ] as const) {
      const team = (await teamStore.getCustomTeam(seasonTeam.customTeamId))!;
      const snapshot = seasonTeam.rosterSnapshot as {
        lineup: Array<{ id: string; look?: Record<string, unknown> }>;
        pitchers: Array<{ id: string; look?: Record<string, unknown> }>;
      };
      for (const [player, savedPlayer] of [
        [team.roster.lineup[0], snapshot.lineup[0]],
        [team.roster.pitchers[0], snapshot.pitchers[0]],
      ] as const) {
        const look = parseLook(player.look)!;
        expect(savedPlayer.id).toBe(player.id);
        expect(savedPlayer.look).toEqual({
          height: look.height,
          weightKg: expect.any(Number),
        });
        expect(savedPlayer.look).not.toHaveProperty("face");
        expect(savedPlayer.look).not.toHaveProperty("beard");
        expect(setup.playerOverrides[side][player.id].physical).toEqual({
          heightCm: look.height,
          weightKg: savedPlayer.look!.weightKg,
        });
      }
    }

    await (await db.seasons.findOne(season.id).exec())!.patch({
      rulesetVersion: MEASUREMENT_EFFECTS_RULESET - 1,
    });
    const oldRulesSetup = await buildSeasonGameSetup(db, game, home, away, null);
    const currentGame = startNewEngineGame(183, buildSetTeamsPayload(setup));
    const oldRulesGame = startNewEngineGame(183, buildSetTeamsPayload(oldRulesSetup));
    for (const [seasonTeam, side] of [
      [home, "home"],
      [away, "away"],
    ] as const) {
      const snapshot = seasonTeam.rosterSnapshot as {
        lineup: Array<{ id: string }>;
        pitchers: Array<{ id: string }>;
      };
      for (const player of [snapshot.lineup[0], snapshot.pitchers[0]]) {
        expect(oldRulesSetup.playerOverrides[side][player.id].physical).toBeUndefined();
        const teamIndex = side === "away" ? 0 : 1;
        const current =
          currentGame.session().running.game.setup.teams[teamIndex].players[player.id];
        const old = oldRulesGame.session().running.game.setup.teams[teamIndex].players[player.id];
        expect(current.ratings.power - old.ratings.power).toBeCloseTo(1.5);
        expect(current.ratings.speed - old.ratings.speed).toBeCloseTo(-1.5);
      }
    }
    currentGame.pitch();
    oldRulesGame.pitch();
    expect(currentGame.events().length).toBeGreaterThan(0);
    expect(oldRulesGame.events().length).toBeGreaterThan(0);
  });

  it("staffs the game from its place in the season schedule", async () => {
    const homeSeasonTeam = makeSeasonTeamRecord("st-home", "season-1", homeCustomTeamId);
    const awaySeasonTeam = makeSeasonTeamRecord("st-away", "season-1", awayCustomTeamId);
    const opener = makeSeasonGameRecord("st-home", "st-away");
    const nextDay = { ...opener, id: "game-2", gameDay: 1 };
    const sameDay = { ...opener, id: "game-3", seriesId: "series-0" };
    await db.seasonGames.bulkInsert([opener, nextDay, sameDay]);

    const umpiresFor = async (game: SeasonGameRecord) =>
      (await buildSeasonGameSetup(db, game, homeSeasonTeam, awaySeasonTeam, null)).umpires!;
    const first = await umpiresFor(opener);

    expect((await umpiresFor(nextDay)).plate).toEqual(first.first);
    const otherCrew = Object.values(await umpiresFor(sameDay)).map((u) => u.id);
    expect(otherCrew).not.toContain(first.plate.id);

    // Another season's games must not change who works this one.
    await db.seasonGames.bulkInsert(
      ["a", "b", "c"].map((s) => ({
        ...opener,
        id: `other-${s}`,
        seasonId: "season-0",
        seriesId: `a-${s}`,
      })),
    );
    expect(await umpiresFor(opener)).toEqual(first);
  });

  it("tells a playoff game how its series stands, and the game on screen keeps it", async () => {
    const homeSeasonTeam = makeSeasonTeamRecord("st-home", "season-1", homeCustomTeamId);
    const awaySeasonTeam = makeSeasonTeamRecord("st-away", "season-1", awayCustomTeamId);
    await db.seasons.insert({
      id: "season-1",
      name: "Spring",
      status: "active",
      createdAt: 1,
      completedAt: null,
      preset: "mini",
      seasonLength: "sprint",
      masterSeed: "seed",
      leagues: [],
      currentGameDay: 0,
      rulesetVersion: CURRENT_RULESET_VERSION,
      playoffFormat: "final",
      userCustomTeamId: null,
    });
    const regular = makeSeasonGameRecord("st-home", "st-away");
    const second = { ...regular, id: "season-1:final:2" };
    const opener = {
      ...makeSeasonGameRecord("st-away", "st-home"),
      id: "season-1:final:1",
      status: "completed",
      boxscore: { homeScore: 5, awayScore: 2 },
    } as SeasonGameRecord;
    await db.seasonGames.bulkInsert([regular, opener, second]);

    const setupOf = (game: SeasonGameRecord) =>
      buildSeasonGameSetup(db, game, homeSeasonTeam, awaySeasonTeam, null);
    expect(await setupOf(regular)).not.toHaveProperty("series");
    const setup = await setupOf(second);
    const series = { bestOf: 3, wins: [1, 0], next: null };
    expect(setup.series).toEqual(series);

    const game = startNewEngineGame(7, buildSetTeamsPayload(setup));
    game.pitch();
    expect(game.view().series).toEqual(series);
  });

  it("throws if home team doc is missing from the DB", async () => {
    const badHomeSeasonTeam = makeSeasonTeamRecord("st-home", "season-1", "nonexistent-team-id");
    const awaySeasonTeam = makeSeasonTeamRecord("st-away", "season-1", awayCustomTeamId);
    const game = makeSeasonGameRecord("st-home", "st-away");

    await expect(
      buildSeasonGameSetup(db, game, badHomeSeasonTeam, awaySeasonTeam, null),
    ).rejects.toThrow(/nonexistent-team-id/);
  });

  it("throws if away team doc is missing from the DB", async () => {
    const homeSeasonTeam = makeSeasonTeamRecord("st-home", "season-1", homeCustomTeamId);
    const badAwaySeasonTeam = makeSeasonTeamRecord("st-away", "season-1", "nonexistent-team-id");
    const game = makeSeasonGameRecord("st-home", "st-away");

    await expect(
      buildSeasonGameSetup(db, game, homeSeasonTeam, badAwaySeasonTeam, null),
    ).rejects.toThrow(/nonexistent-team-id/);
  });

  it("plays with the saved teams, so everyone looks as they do in an exhibition game", async () => {
    const [home, away] = [
      makeSeasonTeamRecord("st-home", "season-1", homeCustomTeamId),
      makeSeasonTeamRecord("st-away", "season-1", awayCustomTeamId),
    ];
    const game = makeSeasonGameRecord("st-home", "st-away");
    const setup = await buildSeasonGameSetup(db, game, home, away, null);
    // 3D finds a team, and how its players look, by these ids in both kinds of game.
    const store = makeCustomTeamStore(() => Promise.resolve(db));
    const team = (await store.getCustomTeam(homeCustomTeamId))!;
    expect(setup.homeTeam).toBe(customTeamToGameId(team));
    const ids = team.roster.lineup.map(({ id }) => id);
    expect(setup.playerOverrides.homeOrder).toEqual(ids);
    expect(team.roster.lineup.every(({ look }) => parseLook(look))).toBe(true);
  });
});
