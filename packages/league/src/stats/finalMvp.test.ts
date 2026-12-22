import { describe, expect, it } from "vitest";

import { finalMvp } from "./finalMvp";
import type { BatterGameStatRecord, PitcherGameStatRecord } from "./types";

const line = (gameId: string, teamId: string, playerId: string) => ({
  id: `${gameId}:${teamId}:${playerId}`,
  gameId,
  teamId,
  opponentTeamId: "",
  playerId,
  nameAtGameTime: `Name of ${playerId}`,
  createdAt: 0,
  schemaVersion: 1,
});

const bat = (
  gameId: string,
  teamId: string,
  playerId: string,
  batting: Partial<BatterGameStatRecord["batting"]>,
): BatterGameStatRecord => ({
  ...line(gameId, teamId, playerId),
  role: "batter",
  batting: {
    atBats: 4,
    hits: 0,
    walks: 0,
    strikeouts: 0,
    rbi: 0,
    singles: 0,
    doubles: 0,
    triples: 0,
    homers: 0,
    sacFlies: 0,
    ...batting,
  },
});

const pitch = (
  playerId: string,
  { outsPitched = 0, strikeoutsRecorded = 0, earnedRuns = 0, saves = 0 },
): PitcherGameStatRecord => ({
  ...line("g1", "won", playerId),
  outsPitched,
  strikeoutsRecorded,
  earnedRuns,
  saves,
  battersFaced: 0,
  pitchesThrown: 0,
  hitsAllowed: 0,
  walksAllowed: 0,
  homersAllowed: 0,
  runsAllowed: earnedRuns,
  holds: 0,
  blownSaves: 0,
});

describe("finalMvp", () => {
  it("adds up a player's games, and leaves out the losers", () => {
    const batters = [
      bat("g1", "won", "steady", { singles: 2, rbi: 1 }),
      bat("g2", "won", "steady", { homers: 1, rbi: 2 }),
      bat("g1", "won", "once", { homers: 1, rbi: 1 }),
      bat("g1", "lost", "star", { homers: 3, rbi: 9 }),
    ];
    const mvp = finalMvp(batters, [], "won");
    expect(mvp).toMatchObject({ playerId: "steady", name: "Name of steady", pitching: null });
    expect(mvp?.batting).toMatchObject({ gamesPlayed: 2, homers: 1, rbi: 3 });
  });

  it("can be a pitcher, but not one who was hit hard", () => {
    const batters = [bat("g1", "won", "hitter", { homers: 1, rbi: 2 })];
    const ace = pitch("ace", { outsPitched: 27, strikeoutsRecorded: 9 });
    const hitHard = pitch("ace", { outsPitched: 27, strikeoutsRecorded: 9, earnedRuns: 5 });
    expect(finalMvp(batters, [ace], "won")?.playerId).toBe("ace");
    expect(finalMvp(batters, [hitHard], "won")?.playerId).toBe("hitter");
  });

  it("is the same player each time when two are level, and nobody without stats", () => {
    const rows = ["b", "a"].map((id) => bat("g1", "won", id, { singles: 1 }));
    expect(finalMvp(rows, [], "won")?.playerId).toBe("a");
    expect(finalMvp(rows.reverse(), [], "won")?.playerId).toBe("a");
    expect(finalMvp([], [], "won")).toBeNull();
  });
});
