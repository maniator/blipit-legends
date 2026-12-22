import { describe, expect, it } from "vitest";

import {
  careerBattingTotals,
  rowsOfSeason,
  summarizeCareer,
  totalBattingByPlayer,
  totalPitchingByPlayer,
} from "./careers";
import type { BatterGameStatRecord, CompletedGameRecord, PitcherGameStatRecord } from "./types";

const row = (gameId: string, playerId: string, teamId: string) => ({
  id: `${gameId}:${teamId}:${playerId}`,
  gameId,
  teamId,
  opponentTeamId: "them",
  playerId,
  nameAtGameTime: `Name in ${gameId}`,
  createdAt: 0,
  schemaVersion: 1,
});

// Every field gets its own value, so that adding up the wrong one shows.
const batted = (gameId: string, playerId: string, times = 1, teamId = "us") =>
  ({
    ...row(gameId, playerId, teamId),
    role: "batter",
    batting: {
      atBats: 100 * times,
      hits: 30 * times,
      walks: 9 * times,
      strikeouts: 20 * times,
      rbi: 11 * times,
      singles: 15 * times,
      doubles: 7 * times,
      triples: 3 * times,
      homers: 5 * times,
      sacFlies: 2 * times,
    },
  }) satisfies BatterGameStatRecord;

const pitched = (gameId: string, playerId: string, times = 1) =>
  ({
    ...row(gameId, playerId, "us"),
    outsPitched: 27 * times,
    battersFaced: 40 * times,
    pitchesThrown: 110 * times,
    hitsAllowed: 8 * times,
    walksAllowed: 3 * times,
    strikeoutsRecorded: 10 * times,
    homersAllowed: 2 * times,
    runsAllowed: 6 * times,
    earnedRuns: 5 * times,
    saves: 1 * times,
    holds: 4 * times,
    blownSaves: 7 * times,
  }) satisfies PitcherGameStatRecord;

const { batting } = batted("g", "p", 3);

describe("career batting", () => {
  const rows = [batted("g1", "ann"), batted("g1", "bo"), batted("g2", "ann", 2)];

  it("adds up each player's rows and keeps the name from the first one", () => {
    expect(totalBattingByPlayer(rows)).toEqual([
      { playerId: "ann", nameAtGameTime: "Name in g1", gamesPlayed: 2, ...batting },
      { playerId: "bo", nameAtGameTime: "Name in g1", gamesPlayed: 1, ...rows[1].batting },
    ]);
    expect(totalBattingByPlayer([])).toEqual([]);
  });

  it("adds up a player over every team, without changing the rows", () => {
    const traded = [batted("g1", "ann"), batted("g2", "ann", 2, "new team")];
    expect(careerBattingTotals(traded)).toEqual({
      ann: { ...batting, gamesPlayed: 2, teamId: "us" },
    });
    expect(traded[0]).toEqual(batted("g1", "ann"));
  });
});

describe("career pitching", () => {
  it("adds up each pitcher's rows", () => {
    const { id, gameId, teamId, opponentTeamId, createdAt, schemaVersion, ...totals } = pitched(
      "g1",
      "cy",
      3,
    );
    expect(totalPitchingByPlayer([pitched("g1", "cy"), pitched("g2", "cy", 2)])).toEqual([
      { ...totals, gamesPlayed: 2 },
    ]);
  });
});

describe("summarizeCareer", () => {
  const game = (id: string, playedAt: number, us: number, them: number, home = true) =>
    ({
      id,
      playedAt,
      seed: "s",
      rngState: null,
      homeTeamId: home ? "us" : "them",
      awayTeamId: home ? "them" : "us",
      homeScore: home ? us : them,
      awayScore: home ? them : us,
      innings: 9,
      schemaVersion: 1,
    }) satisfies CompletedGameRecord;

  it("counts home and road games, ties apart, in the order they were played", () => {
    const summary = summarizeCareer("us", [
      game("d", 4, 6, 1, false),
      game("a", 1, 2, 3),
      game("c", 3, 5, 4),
      game("b", 2, 1, 1, false),
    ]);
    expect(summary).toEqual({
      gamesPlayed: 4,
      wins: 2,
      losses: 1,
      ties: 1,
      winPct: 2 / 3,
      runsScored: 14,
      runsAllowed: 9,
      runDiff: 5,
      rsPerGame: 3.5,
      raPerGame: 2.25,
      streak: "W2",
      last10: { wins: 2, losses: 1, ties: 1 },
    });
  });

  it("counts a game it gets twice once, and breaks equal times by ID", () => {
    const lost = game("a", 1, 0, 1);
    const won = game("b", 1, 1, 0);
    expect(summarizeCareer("us", [won, lost, lost])).toMatchObject({
      gamesPlayed: 2,
      streak: "W1",
    });
  });

  it("keeps only the last ten games in the short record", () => {
    const games = Array.from({ length: 12 }, (_, i) => game(`g${i}`, i, i < 3 ? 0 : 2, 1));
    expect(summarizeCareer("us", games).last10).toEqual({ wins: 9, losses: 1, ties: 0 });
  });

  it("is all zeros with no games", () => {
    expect(summarizeCareer("us", [])).toMatchObject({
      gamesPlayed: 0,
      winPct: 0,
      rsPerGame: 0,
      raPerGame: 0,
      streak: "-",
    });
  });
});

describe("rowsOfSeason", () => {
  it("keeps the lines of the season's games, in the order of the schedule", () => {
    const rows = ["exhibition", "late", "early"].map((gameId) => ({ gameId }));
    const games = [
      { id: "early", gameDay: 0 },
      { id: "unplayed", gameDay: 1 },
      { id: "late", gameDay: 2 },
    ];
    expect(rowsOfSeason(rows, games)).toEqual([{ gameId: "early" }, { gameId: "late" }]);
  });
});
