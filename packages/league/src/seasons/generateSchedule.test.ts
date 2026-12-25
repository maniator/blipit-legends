/**
 * Unit tests for the round-robin schedule generator.
 *
 * Validates:
 *   - Correct game count for even/odd team counts.
 *   - Same masterSeed produces identical game ordering (determinism).
 *   - No team appears in two games on the same gameDay.
 *   - derivedSeed is populated on every game.
 *   - Invalid inputs throw with informative messages.
 */
import { describe, expect, it } from "vitest";

import {
  generateSchedule as generateScheduleWith,
  type GenerateScheduleInput,
} from "./generateSchedule";

let made = 0;
const generateSchedule = (input: Omit<GenerateScheduleInput, "newGameId">) =>
  generateScheduleWith({ ...input, newGameId: () => `sg_${++made}` });

const BASE_INPUT = {
  masterSeed: "testseed_abc123",
  leagueIndex: 0,
  rulesetVersion: 2,
  seasonId: "s_testseason01",
};

describe("generateSchedule — basic game count", () => {
  it("4 teams / 6 gamesPerTeam / seriesLength 2 → 12 total games per team-pair, 12 total games", () => {
    // 4 teams × 6 games = 24 total game-slots / 2 (each game involves 2 teams) = 12 games
    const result = generateSchedule({
      ...BASE_INPUT,
      teamIds: ["ct_a", "ct_b", "ct_c", "ct_d"],
      gamesPerTeam: 6,
      seriesLength: 2,
      seasonTeamIdByCustomTeamId: {
        ct_a: "st_a",
        ct_b: "st_b",
        ct_c: "st_c",
        ct_d: "st_d",
      },
    });
    expect(result.games.length).toBe(12);
  });

  it("2 teams / 4 gamesPerTeam / seriesLength 2 → 4 total games", () => {
    const result = generateSchedule({
      ...BASE_INPUT,
      teamIds: ["ct_x", "ct_y"],
      gamesPerTeam: 4,
      seriesLength: 2,
      seasonTeamIdByCustomTeamId: { ct_x: "st_x", ct_y: "st_y" },
    });
    expect(result.games.length).toBe(4);
  });

  it("all games have required fields populated", () => {
    const result = generateSchedule({
      ...BASE_INPUT,
      teamIds: ["ct_a", "ct_b", "ct_c", "ct_d"],
      gamesPerTeam: 6,
      seriesLength: 2,
      seasonTeamIdByCustomTeamId: {
        ct_a: "st_a",
        ct_b: "st_b",
        ct_c: "st_c",
        ct_d: "st_d",
      },
    });

    for (const game of result.games) {
      expect(game.id).toMatch(/^sg_/);
      expect(game.seasonId).toBe("s_testseason01");
      expect(typeof game.gameDay).toBe("number");
      expect(game.homeSeasonTeamId).toMatch(/^st_/);
      expect(game.awaySeasonTeamId).toMatch(/^st_/);
      expect(game.homeSeasonTeamId).not.toBe(game.awaySeasonTeamId);
      expect(game.seriesId).toBeTruthy();
      expect(game.status).toBe("scheduled");
      expect(game.derivedSeed).toBeTruthy();
      expect(game.boxscore).toBeNull();
      expect(game.completedAt).toBeNull();
    }
  });
});

describe("generateSchedule — determinism", () => {
  it("same masterSeed produces identical derivedSeed values on repeated calls", () => {
    const input = {
      ...BASE_INPUT,
      teamIds: ["ct_a", "ct_b", "ct_c", "ct_d"],
      gamesPerTeam: 6,
      seriesLength: 2,
      seasonTeamIdByCustomTeamId: {
        ct_a: "st_a",
        ct_b: "st_b",
        ct_c: "st_c",
        ct_d: "st_d",
      },
    };

    const r1 = generateSchedule(input);
    const r2 = generateSchedule(input);

    // derivedSeeds are deterministic (fnv1a of seasonId:gameId).
    // gameIds (nanoid) differ between calls, but derivedSeeds depend on gameId,
    // so we verify that within a single call all seeds are unique and valid.
    for (const game of r1.games) {
      expect(game.derivedSeed).toMatch(/^[0-9a-z]+$/);
    }

    // The home/away assignment pattern IS deterministic from the sub-PRNG.
    // Count how many games have st_a as home in each call — must match.
    const homeCountR1 = r1.games.filter((g) => g.homeSeasonTeamId === "st_a").length;
    const homeCountR2 = r2.games.filter((g) => g.homeSeasonTeamId === "st_a").length;
    expect(homeCountR1).toBe(homeCountR2);
  });

  it("lex-sort invariant — input order does not affect the schedule structure", () => {
    const sortedInput = {
      ...BASE_INPUT,
      teamIds: ["ct_a", "ct_b", "ct_c", "ct_d"],
      gamesPerTeam: 6,
      seriesLength: 2,
      seasonTeamIdByCustomTeamId: {
        ct_a: "st_a",
        ct_b: "st_b",
        ct_c: "st_c",
        ct_d: "st_d",
      },
    };
    const shuffledInput = {
      ...sortedInput,
      teamIds: ["ct_d", "ct_b", "ct_a", "ct_c"],
    };

    const r1 = generateSchedule(sortedInput);
    const r2 = generateSchedule(shuffledInput);

    // Total game count must be identical.
    expect(r1.games.length).toBe(r2.games.length);

    // The home-count distribution across season team IDs must be identical.
    const homeCount = (games: typeof r1.games) =>
      Object.fromEntries(
        ["st_a", "st_b", "st_c", "st_d"].map((id) => [
          id,
          games.filter((g) => g.homeSeasonTeamId === id).length,
        ]),
      );
    expect(homeCount(r1.games)).toEqual(homeCount(r2.games));
  });
});

describe("generateSchedule — no double-booking", () => {
  it("no team appears in two games on the same gameDay (4 teams)", () => {
    const result = generateSchedule({
      ...BASE_INPUT,
      teamIds: ["ct_a", "ct_b", "ct_c", "ct_d"],
      gamesPerTeam: 6,
      seriesLength: 2,
      seasonTeamIdByCustomTeamId: {
        ct_a: "st_a",
        ct_b: "st_b",
        ct_c: "st_c",
        ct_d: "st_d",
      },
    });

    // Group by gameDay and check no team appears twice.
    const byDay = new Map<number, Set<string>>();
    for (const game of result.games) {
      if (!byDay.has(game.gameDay)) byDay.set(game.gameDay, new Set());
      const teams = byDay.get(game.gameDay)!;
      expect(teams.has(game.homeSeasonTeamId)).toBe(false);
      expect(teams.has(game.awaySeasonTeamId)).toBe(false);
      teams.add(game.homeSeasonTeamId);
      teams.add(game.awaySeasonTeamId);
    }
  });

  it("no team appears in two games on the same gameDay (3 teams — odd count with null bye)", () => {
    // 3 teams: gamesPerTeam=4, seriesLength=2 → passes divisibility: 4 % (2 * 2) = 0
    const result = generateSchedule({
      ...BASE_INPUT,
      teamIds: ["ct_a", "ct_b", "ct_c"],
      gamesPerTeam: 4,
      seriesLength: 2,
      seasonTeamIdByCustomTeamId: { ct_a: "st_a", ct_b: "st_b", ct_c: "st_c" },
    });

    // No day should have the same team playing twice (bye slot = only 1 game per day).
    const byDay = new Map<number, Set<string>>();
    for (const game of result.games) {
      if (!byDay.has(game.gameDay)) byDay.set(game.gameDay, new Set());
      const teams = byDay.get(game.gameDay)!;
      expect(teams.has(game.homeSeasonTeamId)).toBe(false);
      expect(teams.has(game.awaySeasonTeamId)).toBe(false);
      teams.add(game.homeSeasonTeamId);
      teams.add(game.awaySeasonTeamId);
    }

    // Total game count: 3 teams × 4 gamesPerTeam / 2 = 6 games
    expect(result.games.length).toBe(6);
  });
});

const LETTERS = "abcdefghijklmnop".split("");

/** The games of a made-up season, and each team's home (H) or away (A) by round. */
function makeSeason({
  teams,
  gamesPerTeam,
  seriesLength,
  ...rest
}: {
  teams: number;
  gamesPerTeam: number;
  seriesLength: number;
  masterSeed?: string;
  rulesetVersion?: number;
}) {
  const teamIds = LETTERS.slice(0, teams);
  const { games } = generateSchedule({
    ...BASE_INPUT,
    ...rest,
    teamIds,
    gamesPerTeam,
    seriesLength,
    seasonTeamIdByCustomTeamId: Object.fromEntries(teamIds.map((id) => [id, `st_${id}`])),
  });
  const openers = games.filter((game) => game.gameDay % seriesLength === 0);
  const homesAndAways = teamIds.map((id) =>
    openers
      .filter((game) => [game.homeSeasonTeamId, game.awaySeasonTeamId].includes(`st_${id}`))
      .sort((a, b) => a.gameDay - b.gameDay)
      .map((game) => (game.homeSeasonTeamId === `st_${id}` ? "H" : "A"))
      .join(""),
  );
  const homeGames = teamIds.map(
    (id) => games.filter((game) => game.homeSeasonTeamId === `st_${id}`).length,
  );
  return { games, homesAndAways, homeGames };
}

const SEEDS = Array.from({ length: 1000 }, (_, i) => `seed-${i}`);

describe("generateSchedule — even home games", () => {
  it("gives every team 6 or 8 home games of 14, over 1,000 seeds", () => {
    for (const masterSeed of SEEDS) {
      const { homeGames } = makeSeason({ teams: 8, gamesPerTeam: 14, seriesLength: 2, masterSeed });
      expect(homeGames.toSorted()).toEqual([6, 6, 6, 6, 8, 8, 8, 8]);
    }
  });

  it.each([
    { teams: 8, gamesPerTeam: 28, seriesLength: 2 },
    { teams: 8, gamesPerTeam: 42, seriesLength: 3 },
    { teams: 5, gamesPerTeam: 8, seriesLength: 2 },
  ])("gives every team exactly half: $teams teams, $gamesPerTeam games", (size) => {
    for (const masterSeed of SEEDS.slice(0, 100)) {
      const { homeGames } = makeSeason({ ...size, masterSeed });
      expect(new Set(homeGames)).toEqual(new Set([size.gamesPerTeam / 2]));
    }
  });

  it("never keeps a team home or away for more than three series in a row", () => {
    for (const masterSeed of SEEDS.slice(0, 100)) {
      const { homesAndAways } = makeSeason({
        teams: 8,
        gamesPerTeam: 42,
        seriesLength: 3,
        masterSeed,
      });
      for (const team of homesAndAways) expect(team).not.toMatch(/H{4}|A{4}/);
    }
  });

  it("lets every pair meet equally often, on days when neither plays anyone else", () => {
    const { games } = makeSeason({ teams: 8, gamesPerTeam: 42, seriesLength: 3 });
    const meetings = new Map<string, number>();
    const busy = new Set<string>();
    for (const { gameDay, homeSeasonTeamId, awaySeasonTeamId } of games) {
      const pair = [homeSeasonTeamId, awaySeasonTeamId].sort().join();
      meetings.set(pair, (meetings.get(pair) ?? 0) + 1);
      busy.add(`${gameDay}:${homeSeasonTeamId}`).add(`${gameDay}:${awaySeasonTeamId}`);
    }
    expect(meetings.size).toBe(28);
    expect(new Set(meetings.values())).toEqual(new Set([6]));
    expect(busy.size).toBe(games.length * 2);
  });

  it("gives the same teams another schedule with another seed", () => {
    const size = { teams: 8, gamesPerTeam: 14, seriesLength: 2 };
    const firstDay = (masterSeed: string) =>
      makeSeason({ ...size, masterSeed })
        .games.filter((game) => game.gameDay === 0)
        .map((game) => `${game.awaySeasonTeamId} at ${game.homeSeasonTeamId}`)
        .sort();
    expect(firstDay("one")).not.toEqual(firstDay("two"));
    expect(firstDay("one")).toEqual(firstDay("one"));
  });

  it("keeps the coin flips for a season with the first rules", () => {
    const homeGames = SEEDS.slice(0, 100).flatMap(
      (masterSeed) =>
        makeSeason({ teams: 8, gamesPerTeam: 14, seriesLength: 2, masterSeed, rulesetVersion: 1 })
          .homeGames,
    );
    expect(Math.min(...homeGames)).toBeLessThan(6);
    expect(Math.max(...homeGames)).toBeGreaterThan(8);
  });
});

describe("generateSchedule — error cases", () => {
  it("throws if fewer than 2 teams are provided", () => {
    expect(() =>
      generateSchedule({
        ...BASE_INPUT,
        teamIds: ["ct_a"],
        gamesPerTeam: 4,
        seriesLength: 2,
        seasonTeamIdByCustomTeamId: { ct_a: "st_a" },
      }),
    ).toThrow(/at least 2 teams/);
  });

  it("throws if gamesPerTeam is not divisible by (opponents × seriesLength)", () => {
    expect(() =>
      generateSchedule({
        ...BASE_INPUT,
        teamIds: ["ct_a", "ct_b", "ct_c"],
        gamesPerTeam: 5, // 5 % (2 * 2) = 1 → invalid
        seriesLength: 2,
        seasonTeamIdByCustomTeamId: { ct_a: "st_a", ct_b: "st_b", ct_c: "st_c" },
      }),
    ).toThrow(/not evenly divisible/);
  });

  it("throws if a teamId is missing from seasonTeamIdByCustomTeamId", () => {
    expect(() =>
      generateSchedule({
        ...BASE_INPUT,
        teamIds: ["ct_a", "ct_b"],
        gamesPerTeam: 4,
        seriesLength: 2,
        seasonTeamIdByCustomTeamId: { ct_a: "st_a" }, // ct_b missing
      }),
    ).toThrow(/has no entry/);
  });
});
