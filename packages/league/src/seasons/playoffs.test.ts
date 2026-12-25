import { describe, expect, it } from "vitest";

import { seededRandom } from "../base";
import { generateSchedule } from "./generateSchedule";
import { finalGameNumber, isPlayoffGame, playoffGameOf } from "./playoffGames";
import {
  FINAL_FORMAT,
  finalSeriesOf,
  FOUR_TEAM_FORMAT,
  gamesIfNeeded,
  playoffFormatFor,
  playoffGamesToAdd,
  playoffSeriesOf,
} from "./playoffs";
import { CURRENT_RULESET_VERSION } from "./rulesetVersion";
import { deriveSeasonValues, isSeasonOver, pickChampion } from "./seasonValues";
import { deriveStandings } from "./standings";
import type { SeasonGameRecord } from "./types";

const season = {
  id: "s",
  masterSeed: "m",
  leagues: [],
  rulesetVersion: CURRENT_RULESET_VERSION,
  playoffFormat: FINAL_FORMAT,
};
const teams = ["a", "b", "c", "d"].map((id) => ({ id, customTeamId: `ct_${id}` }));
const teamIds = teams.map(({ id }) => id);

const play = (game: SeasonGameRecord, homeScore: number, awayScore: number): SeasonGameRecord => ({
  ...game,
  status: "completed",
  boxscore: { homeScore, awayScore },
});

const regular = (gameDay: number, home: string, away: string): SeasonGameRecord => ({
  id: `sg_${gameDay}${home}`,
  seasonId: "s",
  gameDay,
  homeSeasonTeamId: home,
  awaySeasonTeamId: away,
  seriesId: "ser",
  status: "scheduled",
  boxscore: null,
  derivedSeed: "",
});

/** b finishes first and a second. */
const REGULAR_SEASON = [
  play(regular(0, "b", "a"), 3, 1),
  play(regular(0, "c", "d"), 1, 0),
  play(regular(1, "b", "c"), 3, 1),
  play(regular(1, "a", "d"), 2, 1),
  play(regular(2, "a", "c"), 2, 1),
];

const add = (games: SeasonGameRecord[]) => [
  ...games,
  ...playoffGamesToAdd({ season, games, teams }),
];

/** Plays the first game that is left. `winner` wins it 5-0. */
const winNext = (games: SeasonGameRecord[], winner: string) => {
  const next = games.find(({ status }) => status !== "completed")!;
  const isHome = next.homeSeasonTeamId === winner;
  return add(
    games.map((game) => (game === next ? play(game, isHome ? 5 : 0, isHome ? 0 : 5) : game)),
  );
};

const hosts = (games: SeasonGameRecord[]) =>
  games
    .filter(isPlayoffGame)
    .map((game) => [finalGameNumber(game), game.gameDay, game.homeSeasonTeamId]);

describe("the final", () => {
  it("starts once the regular season is over, with first place hosting the first game", () => {
    const unfinished = [...REGULAR_SEASON, regular(2, "b", "d")];
    expect(playoffGamesToAdd({ season, games: unfinished, teams })).toEqual([]);

    const games = add(REGULAR_SEASON);
    expect(hosts(games)).toEqual([
      [1, 3, "b"],
      [2, 4, "a"],
    ]);
    expect(finalSeriesOf(games, season)).toMatchObject({
      higherSeed: "b",
      lowerSeed: "a",
      winner: null,
    });
    expect(new Set(games.slice(-2).map(({ derivedSeed }) => derivedSeed)).size).toBe(2);
    // Asking again adds nothing.
    expect(add(games)).toEqual(games);
  });

  it("ends after two games when one team wins both", () => {
    const games = winNext(winNext(add(REGULAR_SEASON), "a"), "a");
    expect(hosts(games)).toHaveLength(2);
    expect(finalSeriesOf(games, season)).toMatchObject({
      winner: "a",
      loser: "b",
      wins: { a: 2, b: 0 },
    });
    expect(isSeasonOver(games, season)).toBe(true);
    expect(pickChampion(games, teamIds, season)).toBe("a");
  });

  it("goes to a third game at first place's park when each team has won one", () => {
    const tied = winNext(winNext(add(REGULAR_SEASON), "a"), "b");
    expect(hosts(tied).at(-1)).toEqual([3, 5, "b"]);
    expect(isSeasonOver(tied, season)).toBe(false);
    expect(pickChampion(tied, teamIds, season)).toBeNull();
    expect(pickChampion(winNext(tied, "b"), teamIds, season)).toBe("b");
  });

  it("doesn't end when its games are missing, or when a game was drawn", () => {
    expect(isSeasonOver(REGULAR_SEASON, season)).toBe(false);
    const games = winNext(add(REGULAR_SEASON), "a");
    const drawn = add(games.map((game) => (game.status === "completed" ? game : play(game, 4, 4))));
    expect(hosts(drawn).at(-1)).toEqual([3, 5, "b"]);
    expect(finalSeriesOf(drawn, season)?.wins).toEqual({ a: 1, b: 0 });
  });

  it("leaves the standings as the regular season ended them", () => {
    const games = winNext(winNext(add(REGULAR_SEASON), "a"), "a");
    const before = deriveStandings(REGULAR_SEASON, teamIds, season.rulesetVersion);
    expect(deriveStandings(games, teamIds, season.rulesetVersion)).toEqual(before);
    expect(deriveSeasonValues(games, teamIds, season.rulesetVersion).standings).toEqual(before);
  });

  it("isn't played in seasons that started without one", () => {
    const older = { ...season, playoffFormat: null };
    expect(playoffGamesToAdd({ season: older, games: REGULAR_SEASON, teams })).toEqual([]);
    expect(isSeasonOver(REGULAR_SEASON, older)).toBe(true);
    expect(pickChampion(REGULAR_SEASON, teamIds, older)).toBe("b");
  });

  it("is for new seasons with one league of at least four teams", () => {
    const league = (count: number) => ({ teamIds: teamIds.slice(0, count) });
    expect(playoffFormatFor([league(4)])).toBe(FINAL_FORMAT);
    expect(playoffFormatFor([league(3)])).toBeNull();
    expect(playoffFormatFor([league(4), league(4)])).toBeNull();
  });

  it("makes way for a four-team playoff when that is chosen for at least eight teams", () => {
    const league = (count: number) => ({
      teamIds: Array.from({ length: count }, (_, i) => `${i}`),
    });
    expect(playoffFormatFor([league(8)], FOUR_TEAM_FORMAT)).toBe(FOUR_TEAM_FORMAT);
    expect(playoffFormatFor([league(7)], FOUR_TEAM_FORMAT)).toBe(FINAL_FORMAT);
    expect(playoffFormatFor([league(8)], FINAL_FORMAT)).toBe(FINAL_FORMAT);
    expect(playoffFormatFor([league(8)], "unheard of")).toBe(FINAL_FORMAT);
  });
});

describe("a playoff between four teams", () => {
  const four = { ...season, playoffFormat: FOUR_TEAM_FORMAT };
  /** The order of the standings: b, a, c, d. */
  const start = () => [
    ...REGULAR_SEASON,
    ...playoffGamesToAdd({ season: four, games: REGULAR_SEASON, teams }),
  ];
  it("says where the games are that a series may still need", () => {
    const [semi1] = playoffSeriesOf(start(), four);
    expect(gamesIfNeeded(semi1)).toEqual([{ number: 3, home: "b", away: "d" }]);
    const final = { ...semi1, round: "final", bestOf: 5 } as const;
    expect(gamesIfNeeded(final).map(({ number, home }) => [number, home])).toEqual([
      [3, "d"],
      [4, "d"],
      [5, "b"],
    ]);
    expect(gamesIfNeeded({ ...final, winner: "b" })).toEqual([]);
  });

  const winGame = (games: SeasonGameRecord[], round: string, winner: string) => {
    const next = games.find(
      (game) => playoffGameOf(game)?.round === round && game.status !== "completed",
    )!;
    const isHome = next.homeSeasonTeamId === winner;
    const played = games.map((game) =>
      game === next ? play(game, isHome ? 5 : 0, isHome ? 0 : 5) : game,
    );
    return [...played, ...playoffGamesToAdd({ season: four, games: played, teams })];
  };
  const calendar = (games: SeasonGameRecord[], round: string) =>
    games
      .filter((game) => playoffGameOf(game)?.round === round)
      .map(({ gameDay, homeSeasonTeamId, awaySeasonTeamId }) =>
        [gameDay, awaySeasonTeamId, homeSeasonTeamId].join(" "),
      );

  it("starts with first against fourth and second against third, on the same days", () => {
    const games = start();
    expect(calendar(games, "semi1")).toEqual(["3 d b", "4 b d"]);
    expect(calendar(games, "semi2")).toEqual(["3 c a", "4 a c"]);
    expect(finalSeriesOf(games, four)).toBeNull();
    expect(playoffGamesToAdd({ season: four, games, teams })).toEqual([]);
  });

  it("starts the final once both semifinals are over, at the team that finished higher", () => {
    let games = start();
    for (const winner of ["d", "d"]) games = winGame(games, "semi1", winner);
    for (const winner of ["a", "c"]) games = winGame(games, "semi2", winner);
    expect(calendar(games, "semi2").at(-1)).toBe("5 c a");
    expect(finalSeriesOf(games, four)).toBeNull();

    games = winGame(games, "semi2", "c");
    // c finished third and d fourth.
    expect(calendar(games, "final")).toEqual(["6 d c", "7 d c", "8 c d"]);
    expect(isSeasonOver(games, four)).toBe(false);
  });

  it("takes three wins in the final, with the fifth game back at the higher team", () => {
    let games = start();
    for (const winner of ["b", "b"]) games = winGame(games, "semi1", winner);
    for (const winner of ["a", "a"]) games = winGame(games, "semi2", winner);
    for (const winner of ["b", "b", "a", "a"]) games = winGame(games, "final", winner);
    expect(calendar(games, "final")).toEqual(["5 a b", "6 a b", "7 b a", "8 b a", "9 a b"]);
    expect(pickChampion(games, teamIds, four)).toBeNull();
    games = winGame(games, "final", "a");
    expect(pickChampion(games, teamIds, four)).toBe("a");
    expect(isSeasonOver(games, four)).toBe(true);
    expect(deriveStandings(games, teamIds, four.rulesetVersion)[0].seasonTeamId).toBe("b");
  });
});

describe("the seeds of playoff games", () => {
  const four = { ...season, playoffFormat: FOUR_TEAM_FORMAT };
  const seedsOf = (games: SeasonGameRecord[]) =>
    Object.fromEntries(
      games.filter(isPlayoffGame).map(({ seriesId, derivedSeed, id }) => {
        const { round, number } = playoffGameOf({ id })!;
        expect(seriesId).toContain(round);
        return [`${round} ${number}`, derivedSeed];
      }),
    );
  /** Plays every game, each won by the team that comes first in `order`, except those drawn. */
  const playAll = (rules: typeof season, order: string, drawn: string[] = []) => {
    let games = [...REGULAR_SEASON];
    for (;;) {
      games = [...games, ...playoffGamesToAdd({ season: rules, games, teams })];
      const next = games.find(({ status }) => status !== "completed");
      if (!next) return games;
      const { round, number } = playoffGameOf(next)!;
      const isDraw = drawn.includes(`${round} ${number}`);
      const homeWins = order.indexOf(next.homeSeasonTeamId) < order.indexOf(next.awaySeasonTeamId);
      const played = isDraw ? play(next, 4, 4) : play(next, homeWins ? 5 : 0, homeWins ? 0 : 5);
      games = games.map((game) => (game === next ? played : game));
    }
  };

  it("belong to the round and the number of the game, whoever plays in it", () => {
    const seeds = seedsOf(playAll(four, "abcd"));
    const others = seedsOf(playAll({ ...four, id: "another season" }, "dcba"));
    expect(others).toEqual(seeds);
    expect(new Set(Object.values(seeds)).size).toBe(Object.keys(seeds).length);
  });

  it("stay as they are when draws make a series longer", () => {
    const seeds = seedsOf(playAll(four, "abcd"));
    const longer = seedsOf(playAll(four, "abcd", ["semi1 1", "final 2", "final 3"]));
    expect(Object.keys(longer)).toEqual(expect.arrayContaining(["semi1 3", "final 4", "final 5"]));
    expect(longer).toMatchObject(seeds);
  });

  it("follow the season's seed", () => {
    const seeds = Object.values(seedsOf(playAll(four, "abcd")));
    const others = Object.values(seedsOf(playAll({ ...four, masterSeed: "n" }, "abcd")));
    expect(others.filter((seed) => seeds.includes(seed))).toEqual([]);
  });

  it("still come from the season's ID and the teams in a season that began that way", () => {
    const older = { ...season, rulesetVersion: 5 };
    const games = playAll(older, "ab", ["final 1"]);
    // The seeds that these games had before one seed decided the whole season.
    expect(seedsOf(games)).toEqual({
      "final 1": "82bkfd",
      "final 2": "hr1q1f",
      "final 3": "1rfyp21",
    });
    expect(seedsOf(playAll({ ...older, masterSeed: "n" }, "ab", ["final 1"]))).toEqual(
      seedsOf(games),
    );
  });
});

it.each([
  { playoffFormat: FINAL_FORMAT, winsForTitle: 2, lengths: [2, 3], rounds: 1 },
  { playoffFormat: FOUR_TEAM_FORMAT, winsForTitle: 3, lengths: [3, 4, 5], rounds: 3 },
])("ends each of 200 seasons with one champion ($playoffFormat)", (expected) => {
  const { playoffFormat, winsForTitle } = expected;
  const clubs = Array.from({ length: 8 }, (_, i) => ({ id: `st_${i}`, customTeamId: `ct_${i}` }));
  const ids = clubs.map(({ id }) => id);
  const lengths = new Set<number>();
  for (let seed = 0; seed < 200; seed++) {
    const rng = seededRandom(seed);
    const run = { ...season, playoffFormat, id: `s_${seed}` };
    let made = 0;
    const { games: schedule } = generateSchedule({
      newGameId: () => `sg_${++made}`,
      masterSeed: String(seed),
      leagueIndex: 0,
      rulesetVersion: run.rulesetVersion,
      teamIds: clubs.map(({ customTeamId }) => customTeamId),
      gamesPerTeam: 14,
      seriesLength: 2,
      seasonId: run.id,
      seasonTeamIdByCustomTeamId: Object.fromEntries(clubs.map((c) => [c.customTeamId, c.id])),
    });
    let games: SeasonGameRecord[] = schedule;
    for (
      let left = 0;
      left !== -1;
      left = games.findIndex(({ status }) => status !== "completed")
    ) {
      const awayScore = Math.floor(rng() * 8);
      const homeScore = Math.floor(rng() * 8);
      const extraInnings = homeScore === awayScore ? 1 : 0;
      games = games.with(left, play(games[left], homeScore + extraInnings, awayScore));
      games = [...games, ...playoffGamesToAdd({ season: run, games, teams: clubs })];
    }
    const series = finalSeriesOf(games, run)!;
    const champion = pickChampion(games, ids, run)!;
    expect(isSeasonOver(games, run)).toBe(true);
    expect(series.wins[champion]).toBe(winsForTitle);
    expect(series.wins[series.loser!]).toBeLessThan(winsForTitle);
    expect(playoffSeriesOf(games, run)).toHaveLength(expected.rounds);
    // Nobody plays twice on a day, and every game has its own seed.
    const slots = games.flatMap((game) =>
      [game.homeSeasonTeamId, game.awaySeasonTeamId].map((id) => `${game.gameDay} ${id}`),
    );
    expect(new Set(slots).size).toBe(slots.length);
    expect(new Set(games.map(({ derivedSeed }) => derivedSeed)).size).toBe(games.length);
    const [first, second] = [series.higherSeed, series.lowerSeed].map((id) =>
      deriveStandings(games, ids, run.rulesetVersion).findIndex((row) => row.seasonTeamId === id),
    );
    expect(first).toBeLessThan(second);
    expect(second).toBeLessThan(expected.rounds === 1 ? 2 : 4);
    lengths.add(series.games.length);
  }
  expect([...lengths].sort()).toEqual(expected.lengths);
});
