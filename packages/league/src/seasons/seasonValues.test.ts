import { describe, expect, it } from "vitest";

import type { SeasonRules } from "./playoffs";
import { deriveSeasonValues, isSeasonOver, pickChampion, type PitcherRest } from "./seasonValues";
import type { SeasonGameRecord } from "./types";

const rest = (id: string, pitcherDaysRest: number): PitcherRest => ({
  id,
  pitcherDaysRest,
  pitcherAvailability: 1,
  pitcherStartsThisSeason: 1,
});

const game = (
  gameDay: number,
  [home, away]: [string, string],
  boxscore?: Record<string, unknown>,
): SeasonGameRecord => ({
  id: `${gameDay}${home}`,
  seasonId: "s",
  gameDay,
  homeSeasonTeamId: home,
  awaySeasonTeamId: away,
  seriesId: "series",
  status: boxscore ? "completed" : "scheduled",
  boxscore: boxscore ?? null,
  derivedSeed: "seed",
});

const won = { homeScore: 3, awayScore: 1 };

describe("deriveSeasonValues", () => {
  it("works everything out from the games, in whatever order they come", () => {
    const games = [
      game(2, ["a", "b"]),
      game(1, ["b", "a"], { ...won, pitcherRest: { a: [rest("a1", 0)], b: [rest("b1", 1)] } }),
      game(0, ["a", "b"], { ...won, pitcherRest: { a: [rest("a1", 9)], b: [rest("b1", 9)] } }),
    ];
    const before = structuredClone(games);
    const { standings, pitcherRest, nextGameDay } = deriveSeasonValues(games, ["a", "b"], 1);

    expect(standings.map(({ seasonTeamId, wins, losses }) => [seasonTeamId, wins, losses])).toEqual(
      [
        ["a", 1, 1],
        ["b", 1, 1],
      ],
    );
    expect(pitcherRest).toEqual([rest("a1", 0), rest("b1", 1)]);
    expect(nextGameDay).toBe(2);
    expect(games).toEqual(before);
  });

  it("stays on a day until all of its games are over", () => {
    const games = [game(0, ["a", "b"], won), game(0, ["c", "d"]), game(1, ["a", "c"], won)];
    expect(deriveSeasonValues(games, ["a", "b", "c", "d"], 1).nextGameDay).toBe(0);
  });

  it("moves past the last day once everything is played, and starts at 0 with no games", () => {
    expect(deriveSeasonValues([game(13, ["a", "b"], won)], ["a", "b"], 1).nextGameDay).toBe(14);
    expect(deriveSeasonValues([], ["a"], 1)).toMatchObject({ pitcherRest: [], nextGameDay: 0 });
  });

  it("counts the days a team has off before its next game", () => {
    const games = [game(3, ["a", "b"], won), game(5, ["c", "d"], won), game(6, ["a", "c"])];
    const { daysOff } = deriveSeasonValues(games, ["a", "b", "c", "d"], 1);
    expect(daysOff).toEqual({ a: 2, b: 0, c: 0, d: 0 });
  });

  it("knows no rest from a game finished before rest was kept with it", () => {
    expect(deriveSeasonValues([game(0, ["a", "b"], won)], ["a", "b"], 1).pitcherRest).toEqual([]);
  });
});

describe("the end of a season without a final", () => {
  const older: SeasonRules = { rulesetVersion: 1 };

  it("is over only once every game has been played", () => {
    expect(isSeasonOver([game(0, ["a", "b"], won), game(1, ["b", "a"])], older)).toBe(false);
    expect(isSeasonOver([game(0, ["a", "b"], won), game(1, ["b", "a"], won)], older)).toBe(true);
  });

  it("makes the standings leader the champion", () => {
    expect(pickChampion([game(0, ["b", "a"], won)], ["a", "b"], older)).toBe("b");
    expect(pickChampion([], [], older)).toBeNull();
  });
});
