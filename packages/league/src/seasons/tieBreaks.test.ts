import { describe, expect, it } from "vitest";

import { HEAD_TO_HEAD_RULESET } from "./rulesetVersion";
import { deriveStandings } from "./standings";
import type { SeasonGameRecord } from "./types";

type Result = [home: string, homeScore: number, awayScore: number, away: string];

const makeGames = (results: Result[]): SeasonGameRecord[] =>
  results.map(([home, homeScore, awayScore, away], i) => ({
    id: `sg_${i}`,
    seasonId: "s",
    gameDay: i,
    homeSeasonTeamId: home,
    awaySeasonTeamId: away,
    seriesId: `ser_${i}`,
    status: "completed",
    derivedSeed: "",
    completedAt: 0,
    claimedBy: null,
    boxscore: { homeScore, awayScore },
  }));

const rank = (results: Result[], teams: string[], rulesetVersion = HEAD_TO_HEAD_RULESET) =>
  deriveStandings(makeGames(results), teams, rulesetVersion).map(
    ({ seasonTeamId, wonTieBy }) => `${seasonTeamId}${wonTieBy ? ` ${wonTieBy}` : ""}`,
  );

/** One win and one loss for each of a and b: a beat b, and b has by far the better runs. */
const A_BEAT_B: Result[] = [
  ["a", 2, 1, "b"],
  ["c", 1, 0, "a"],
  ["b", 20, 0, "d"],
];

describe("two teams with the same record", () => {
  it("are put in order by the game between them", () => {
    expect(rank(A_BEAT_B, ["d", "c", "b", "a"])).toEqual(["c", "a head-to-head", "b", "d"]);
  });

  it("are put in order by runs in seasons that started before that rule", () => {
    expect(rank(A_BEAT_B, ["a", "b", "c", "d"], HEAD_TO_HEAD_RULESET - 1)).toEqual([
      "c",
      "b",
      "a",
      "d",
    ]);
  });

  it("go by run difference when they split their games or never met", () => {
    const split: Result[] = [
      ["a", 2, 1, "b"],
      ["b", 5, 1, "a"],
    ];
    expect(rank(split, ["a", "b"])).toEqual(["b run-differential", "a"]);
    const apart: Result[] = [
      ["a", 2, 1, "c"],
      ["b", 9, 1, "d"],
    ];
    expect(rank(apart, ["a", "b", "c", "d"]).slice(0, 2)).toEqual(["b run-differential", "a"]);
  });

  it("go by a coin flip that lands the same way each time", () => {
    const even: Result[] = [
      ["a", 2, 1, "b"],
      ["b", 2, 1, "a"],
    ];
    expect(rank(even, ["a", "b"])).toEqual(["a coin-flip", "b"]);
    expect(rank(even, ["b", "a"])).toEqual(["a coin-flip", "b"]);
    // Sorting by language would put these the other way round.
    const mixedCase: Result[] = [
      ["a", 2, 1, "B"],
      ["B", 2, 1, "a"],
    ];
    expect(rank(mixedCase, ["a", "B"])).toEqual(["B coin-flip", "a"]);
  });

  it("count a drawn game between them as half a win each", () => {
    expect(
      rank(
        [
          ["a", 3, 3, "b"],
          ["b", 1, 0, "c"],
          ["a", 4, 0, "d"],
        ],
        ["a", "b", "c", "d"],
      ).slice(0, 2),
    ).toEqual(["a run-differential", "b"]);
  });
});

describe("three teams with the same record", () => {
  it("are compared together, and the last two start again", () => {
    // Among themselves a won 2, b 1 and c 0. Games against x and y even their records out.
    const results: Result[] = [
      ["a", 1, 0, "b"],
      ["a", 1, 0, "c"],
      ["b", 1, 0, "c"],
      ["x", 1, 0, "a"],
      ["x", 1, 0, "a"],
      ["x", 1, 0, "b"],
      ["b", 1, 0, "y"],
      ["c", 9, 0, "y"],
      ["c", 9, 0, "y"],
    ];
    expect(rank(results, ["c", "b", "a", "x", "y"])).toEqual([
      "x",
      "a head-to-head",
      "b head-to-head",
      "c",
      "y",
    ]);
  });

  it("go by run difference when each beat one of the others", () => {
    const circle: Result[] = [
      ["a", 1, 0, "b"],
      ["b", 5, 0, "c"],
      ["c", 2, 0, "a"],
    ];
    // b leads on runs. Of the two that are left, c beat a, although a has the better runs.
    expect(rank(circle, ["a", "b", "c"])).toEqual(["b run-differential", "c head-to-head", "a"]);
  });

  it("let the games between the two best decide once the third falls away", () => {
    const times = (n: number, result: Result): Result[] => Array.from({ length: n }, () => result);
    // Among the three, a and b both won 5 of 8 and c won 2. Between a and b, a won 3 of 4.
    const results: Result[] = [
      ...times(3, ["a", 1, 0, "b"]),
      ...times(1, ["b", 9, 0, "a"]),
      ...times(2, ["a", 1, 0, "c"]),
      ...times(2, ["c", 1, 0, "a"]),
      ...times(4, ["b", 9, 0, "c"]),
      ...times(8, ["c", 1, 0, "y"]),
    ];
    expect(rank(results, ["c", "b", "a", "y"])).toEqual([
      "a head-to-head",
      "b head-to-head",
      "c",
      "y",
    ]);
  });
});
