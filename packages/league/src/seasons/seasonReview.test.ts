import { describe, expect, it } from "vitest";

import { bestGames, titleRace } from "./seasonReview";
import type { TeamStandingRow } from "./standings";
import type { SeasonGameRecord } from "./types";

const row = (seasonTeamId: string, wins: number, losses: number): TeamStandingRow => ({
  seasonTeamId,
  wins,
  losses,
  ties: 0,
  winPct: wins / (wins + losses),
  runDifferential: 0,
});

const sum = (runs: number[]) => runs.reduce((a, b) => a + b, 0);

/** A finished game with these runs in each inning. */
const game = (id: string, away: number[], home: number[], gameDay = 0): SeasonGameRecord =>
  ({
    id,
    gameDay,
    status: "completed",
    boxscore: { awayScore: sum(away), homeScore: sum(home), lineScore: [away, home] },
  }) as unknown as SeasonGameRecord;

const nine = (...runs: number[]) => [...runs, ...Array<number>(9 - runs.length).fill(0)];

describe("titleRace", () => {
  it("counts games ahead, by halves", () => {
    expect(titleRace([row("a", 10, 4), row("b", 9, 4), row("c", 5, 9)])).toMatchObject({
      gamesAhead: 0.5,
      rivals: [{ seasonTeamId: "b" }],
    });
  });

  it("names every team that finished level", () => {
    const race = titleRace([row("a", 9, 5), row("b", 9, 5), row("c", 9, 5), row("d", 8, 6)]);
    expect(race?.gamesAhead).toBe(0);
    expect(race?.rivals.map(({ seasonTeamId }) => seasonTeamId)).toEqual(["b", "c"]);
  });

  it("needs two teams", () => {
    expect(titleRace([])).toBeNull();
    expect(titleRace([row("a", 1, 0)])).toBeNull();
  });
});

describe("bestGames", () => {
  const kinds = (games: SeasonGameRecord[]) =>
    bestGames(games).map(({ kind, game: { id } }) => `${kind} ${id}`);

  it("finds the comeback, the marathon, the rout and the slugfest", () => {
    const comeback = game("comeback", nine(4), nine(0, 0, 5));
    const marathon = game("marathon", [...nine(), 0, 1], [...nine(), 0, 0]);
    const rout = game("rout", nine(12), nine(1));
    const slugfest = game("slugfest", nine(2, 9), nine(3, 9));
    expect(kinds([rout, slugfest, marathon, comeback])).toEqual([
      "comeback comeback",
      "longest marathon",
      "biggest-win rout",
      "most-runs slugfest",
    ]);
  });

  it("measures how far the winner was behind, whichever side won", () => {
    const visitorsWon = game("v", nine(0, 0, 5), nine(3, 1));
    expect(bestGames([visitorsWon])[0]).toMatchObject({ kind: "comeback", deficit: 4 });
    // The home team answers in the same inning, but was 3 behind in the middle of it.
    const homeWon = game("h", nine(3), nine(4));
    expect(bestGames([homeWon])[0]).toMatchObject({ kind: "comeback", deficit: 3 });
  });

  it("reads a home half that was never played", () => {
    expect(bestGames([game("g", nine(0), nine(2).slice(0, 8))])[0]).toMatchObject({
      kind: "biggest-win",
      innings: 9,
    });
  });

  it("lists no game twice, and takes the earlier of two equal ones", () => {
    const late = game("late", nine(9), nine(0), 5);
    const early = game("early", nine(9), nine(0), 1);
    expect(kinds([late, early])).toEqual(["biggest-win early", "most-runs late"]);
  });

  it("leaves out forfeits and games nobody played", () => {
    const forfeit = game("forfeit", [], []);
    forfeit.boxscore = { ...forfeit.boxscore, homeScore: 9 };
    const drawn = { ...game("drawn", [], []), boxscore: { awayScore: 20, homeScore: 1 } };
    const pending = { ...game("pending", nine(1), nine(0)), status: "scheduled" as const };
    expect(bestGames([forfeit, drawn, pending])).toEqual([]);
    expect(bestGames([])).toEqual([]);
  });
});
