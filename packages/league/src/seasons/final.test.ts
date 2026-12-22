import { describe, expect, it } from "vitest";

import { seededRandom } from "../base";
import { FINAL_FORMAT, finalSeriesOf, gamesToAddToFinal, playoffFormatFor } from "./final";
import { finalGameNumber, isFinalGame } from "./finalGames";
import { generateSchedule } from "./generateSchedule";
import { CURRENT_RULESET_VERSION } from "./rulesetVersion";
import { deriveSeasonValues, isSeasonOver, pickChampion } from "./seasonValues";
import { deriveStandings } from "./standings";
import type { SeasonGameRecord } from "./types";

const season = { id: "s", rulesetVersion: CURRENT_RULESET_VERSION, playoffFormat: FINAL_FORMAT };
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
  ...gamesToAddToFinal({ season, games, teams }),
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
    .filter(isFinalGame)
    .map((game) => [finalGameNumber(game), game.gameDay, game.homeSeasonTeamId]);

describe("the final", () => {
  it("starts once the regular season is over, with first place hosting the first game", () => {
    const unfinished = [...REGULAR_SEASON, regular(2, "b", "d")];
    expect(gamesToAddToFinal({ season, games: unfinished, teams })).toEqual([]);

    const games = add(REGULAR_SEASON);
    expect(hosts(games)).toEqual([
      [1, 3, "b"],
      [2, 4, "a"],
    ]);
    expect(finalSeriesOf(games)).toMatchObject({ firstPlace: "b", secondPlace: "a", winner: null });
    expect(new Set(games.slice(-2).map(({ derivedSeed }) => derivedSeed)).size).toBe(2);
    // Asking again adds nothing.
    expect(add(games)).toEqual(games);
  });

  it("ends after two games when one team wins both", () => {
    const games = winNext(winNext(add(REGULAR_SEASON), "a"), "a");
    expect(hosts(games)).toHaveLength(2);
    expect(finalSeriesOf(games)).toMatchObject({ winner: "a", loser: "b", wins: { a: 2, b: 0 } });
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
    expect(finalSeriesOf(drawn)?.wins).toEqual({ a: 1, b: 0 });
  });

  it("leaves the standings as the regular season ended them", () => {
    const games = winNext(winNext(add(REGULAR_SEASON), "a"), "a");
    const before = deriveStandings(REGULAR_SEASON, teamIds, season.rulesetVersion);
    expect(deriveStandings(games, teamIds, season.rulesetVersion)).toEqual(before);
    expect(deriveSeasonValues(games, teamIds, season.rulesetVersion).standings).toEqual(before);
  });

  it("isn't played in seasons that started without one", () => {
    const older = { ...season, playoffFormat: null };
    expect(gamesToAddToFinal({ season: older, games: REGULAR_SEASON, teams })).toEqual([]);
    expect(isSeasonOver(REGULAR_SEASON, older)).toBe(true);
    expect(pickChampion(REGULAR_SEASON, teamIds, older)).toBe("b");
  });

  it("is for new seasons with one league of at least four teams", () => {
    const league = (count: number) => ({ teamIds: teamIds.slice(0, count) });
    expect(playoffFormatFor([league(4)])).toBe(FINAL_FORMAT);
    expect(playoffFormatFor([league(3)])).toBeNull();
    expect(playoffFormatFor([league(4), league(4)])).toBeNull();
  });
});

it("ends each of 200 seasons with one champion who won exactly two games of the final", () => {
  const clubs = Array.from({ length: 8 }, (_, i) => ({ id: `st_${i}`, customTeamId: `ct_${i}` }));
  const ids = clubs.map(({ id }) => id);
  const lengths = new Set<number>();
  for (let seed = 0; seed < 200; seed++) {
    const rng = seededRandom(seed);
    const run = { ...season, id: `s_${seed}` };
    let made = 0;
    const { games: schedule } = generateSchedule({
      newGameId: () => `sg_${++made}`,
      masterSeed: String(seed),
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
      games = [...games, ...gamesToAddToFinal({ season: run, games, teams: clubs })];
    }
    const series = finalSeriesOf(games)!;
    const champion = pickChampion(games, ids, run)!;
    expect(isSeasonOver(games, run)).toBe(true);
    expect(series.wins[champion]).toBe(2);
    expect(series.wins[series.loser!]).toBeLessThan(2);
    const topTwo = deriveStandings(games, ids, run.rulesetVersion).slice(0, 2);
    expect(topTwo.map(({ seasonTeamId }) => seasonTeamId)).toEqual([
      series.firstPlace,
      series.secondPlace,
    ]);
    lengths.add(series.games.length);
  }
  expect([...lengths].sort()).toEqual([2, 3]);
});
