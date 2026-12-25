import { describe, expect, it } from "vitest";

import { playoffGameId, type PlayoffRound } from "./playoffGames";
import { FINAL_FORMAT, FOUR_TEAM_FORMAT, TWO_LEAGUE_FORMAT } from "./playoffs";
import { type SeriesStakes, seriesStakesOf, wonWith } from "./seriesStakes";
import type { SeasonGameRecord } from "./types";

const game = (
  round: PlayoffRound,
  number: number,
  { home = "a", score }: { home?: "a" | "b"; score?: [home: number, away: number] } = {},
): SeasonGameRecord => ({
  id: playoffGameId("s", { round, number }),
  seasonId: "s",
  gameDay: number,
  homeSeasonTeamId: home,
  awaySeasonTeamId: home === "a" ? "b" : "a",
  seriesId: round,
  status: score ? "completed" : "scheduled",
  boxscore: score ? { homeScore: score[0], awayScore: score[1] } : null,
  derivedSeed: "",
});

describe("what a playoff game is about", () => {
  it("counts the wins of the two sides before it, wherever they were won", () => {
    // a won at home, then b won at home, and a hosts the third.
    const games = [
      game("final", 1, { score: [4, 1] }),
      game("final", 2, { home: "b", score: [3, 2] }),
      game("final", 3),
    ];
    const rules = { playoffFormat: FINAL_FORMAT };
    expect(seriesStakesOf(games[0], games, rules)?.wins).toEqual([0, 0]);
    // b hosts, so a's win is the visitors'.
    expect(seriesStakesOf(games[1], games, rules)?.wins).toEqual([1, 0]);
    expect(seriesStakesOf(games[2], games, rules)).toEqual({
      bestOf: 3,
      wins: [1, 1],
      next: null,
    });
  });

  it("leaves out its own score, for a game that is played again", () => {
    const games = [
      game("final", 1, { score: [4, 1] }),
      game("final", 2, { home: "b", score: [0, 9] }),
    ];
    expect(seriesStakesOf(games[1], games, { playoffFormat: FINAL_FORMAT })?.wins).toEqual([1, 0]);
  });

  it("knows where the winners go", () => {
    const next = (round: PlayoffRound, playoffFormat: string) => {
      const only = game(round, 1);
      return seriesStakesOf(only, [only], { playoffFormat })?.next;
    };
    expect(next("semi2", FOUR_TEAM_FORMAT)).toBe("final");
    expect(next("east-semi1", TWO_LEAGUE_FORMAT)).toBe("league_final");
    expect(next("west-final", TWO_LEAGUE_FORMAT)).toBe("final");
    expect(next("final", TWO_LEAGUE_FORMAT)).toBeNull();
  });

  it("says nothing about a game of the regular season", () => {
    const regular = { ...game("final", 1), id: "s:12" };
    expect(seriesStakesOf(regular, [regular], { playoffFormat: FINAL_FORMAT })).toBeNull();
  });
});

describe("what a win is worth", () => {
  const stakes = (bestOf: SeriesStakes["bestOf"], wins: [number, number], title = true) => ({
    bestOf,
    wins,
    next: title ? null : ("final" as const),
  });

  it("is the title only for the side that needs one more in the final", () => {
    expect(wonWith(stakes(7, [3, 2]), 0)).toBe("title");
    expect(wonWith(stakes(7, [3, 2]), 1)).toBe("game");
    expect(wonWith(stakes(5, [2, 2]), 1)).toBe("title");
    expect(wonWith(stakes(3, [0, 0]), 0)).toBe("game");
  });

  it("is a series before the final, and a game outside the playoffs", () => {
    expect(wonWith(stakes(3, [0, 1], false), 1)).toBe("series");
    expect(wonWith(undefined, 1)).toBe("game");
    expect(wonWith(null, 0)).toBe("game");
  });
});
