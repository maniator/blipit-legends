import { describe, expect, it } from "vitest";

import { battingLeaders, pitchingLeaders } from "./leaders";
import type { TeamCareerBattingStatsRow, TeamCareerPitchingStatsRow } from "./types";

const batter = (name: string, stats: Partial<TeamCareerBattingStatsRow>) => ({
  playerId: `id ${name}`,
  nameAtGameTime: name,
  gamesPlayed: 1,
  atBats: 0,
  hits: 0,
  walks: 0,
  strikeouts: 0,
  rbi: 0,
  singles: 0,
  doubles: 0,
  triples: 0,
  homers: 0,
  sacFlies: 0,
  ...stats,
});

const pitcher = (name: string, stats: Partial<TeamCareerPitchingStatsRow>) => ({
  playerId: `id ${name}`,
  nameAtGameTime: name,
  gamesPlayed: 1,
  outsPitched: 0,
  battersFaced: 0,
  pitchesThrown: 0,
  hitsAllowed: 0,
  walksAllowed: 0,
  strikeoutsRecorded: 0,
  homersAllowed: 0,
  runsAllowed: 0,
  earnedRuns: 0,
  saves: 0,
  holds: 0,
  blownSaves: 0,
  ...stats,
});

describe("battingLeaders", () => {
  it("picks a leader for each number, and needs enough at bats for the average", () => {
    const rows = [
      batter("Ann", { homers: 9, atBats: 20, hits: 5 }),
      batter("Bo", { rbi: 30, atBats: 20, hits: 6 }),
      batter("Cy", { atBats: 19, hits: 19 }),
    ];
    const { hrLeader, rbiLeader, avgLeader } = battingLeaders(rows, 20);
    expect(hrLeader).toEqual({
      playerId: "id Ann",
      nameAtGameTime: "Ann",
      value: 9,
      gamesPlayed: 1,
    });
    expect(rbiLeader).toMatchObject({ nameAtGameTime: "Bo", value: 30 });
    expect(avgLeader).toMatchObject({ nameAtGameTime: "Bo", value: 0.3 });
  });

  it("breaks ties by games played, then by name", () => {
    const tied = [
      batter("Cy", { homers: 4 }),
      batter("Bo", { homers: 4 }),
      batter("Di", { homers: 4, gamesPlayed: 2 }),
    ];
    expect(battingLeaders(tied, 0).hrLeader?.nameAtGameTime).toBe("Di");
    expect(battingLeaders(tied.slice(0, 2), 0).hrLeader?.nameAtGameTime).toBe("Bo");
  });

  it("has no leader without players, and averages nobody's at bats as zero", () => {
    expect(battingLeaders([], 0)).toEqual({ hrLeader: null, avgLeader: null, rbiLeader: null });
    expect(battingLeaders([batter("Ann", {})], 0).avgLeader?.value).toBe(0);
  });
});

describe("pitchingLeaders", () => {
  it("gives the ERA lead to the lowest one with enough outs", () => {
    const rows = [
      pitcher("Ann", { outsPitched: 30, earnedRuns: 10, saves: 3 }),
      pitcher("Bo", { outsPitched: 30, earnedRuns: 5, strikeoutsRecorded: 40 }),
      pitcher("Cy", { outsPitched: 29 }),
    ];
    const { eraLeader, savesLeader, strikeoutsLeader } = pitchingLeaders(rows, 30);
    expect(eraLeader).toMatchObject({ nameAtGameTime: "Bo", value: 4.5 });
    expect(savesLeader).toMatchObject({ nameAtGameTime: "Ann", value: 3 });
    expect(strikeoutsLeader).toMatchObject({ nameAtGameTime: "Bo", value: 40 });
  });

  it("never lets a pitcher without an out lead in ERA, and breaks ties like batting", () => {
    const rows = [
      pitcher("Cy", { outsPitched: 3, earnedRuns: 1 }),
      pitcher("Bo", { outsPitched: 3, earnedRuns: 1 }),
      pitcher("Ann", {}),
    ];
    expect(pitchingLeaders(rows, 0).eraLeader?.nameAtGameTime).toBe("Bo");
    expect(
      pitchingLeaders([...rows, pitcher("Di", { saves: 0, gamesPlayed: 3 })], 0).savesLeader
        ?.nameAtGameTime,
    ).toBe("Di");
    expect(pitchingLeaders([], 0).eraLeader).toBeNull();
  });
});
