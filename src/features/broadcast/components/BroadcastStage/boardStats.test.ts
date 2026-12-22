import type { TeamLook } from "@feat/broadcast/renderer/types";
import { describe, expect, it } from "vitest";

import { makeMatchupState, playGame } from "@test/helpers/broadcast";

import { scoreboardFeed } from "./boardStats";

const LOOKS = ["AWY", "HOM"].map((abbreviation, i) => ({
  primary: "#123456",
  secondary: "#ffffff",
  home: i === 1,
  abbreviation,
})) as [TeamLook, TeamLook];

const sum = (numbers: readonly number[]): number => numbers.reduce((a, b) => a + b, 0);

describe("scoreboardFeed", () => {
  it("starts empty", () => {
    const { stats, score } = scoreboardFeed(makeMatchupState(), LOOKS);
    expect(score).toEqual([0, 0]);
    expect(stats).toMatchObject({ hits: [0, 0], homers: [0, 0], strikeouts: [0, 0], final: false });
    expect(stats!.batter.today).toBeNull();
    expect(stats!.batter.name).not.toBe("");
  });

  it("adds up after every play of whole games", () => {
    for (const seed of [11, 23]) {
      const { events, final } = playGame(seed);
      for (const { after } of events) {
        const { stats, score, inning } = scoreboardFeed(after, LOOKS);
        expect(stats!.runs.map(sum)).toEqual(score);
        expect(Math.max(...stats!.runs.map((line) => line.length))).toBeLessThanOrEqual(inning);
        expect(stats!.runs.flat().every(Number.isInteger)).toBe(true);
        for (const team of [0, 1] as const)
          expect(stats!.hits[team]).toBeGreaterThanOrEqual(stats!.homers[team]);
      }
      const last = scoreboardFeed(final, LOOKS);
      // A strikeout belongs to the side that was pitching.
      const struckOut = (team: 0 | 1) => final.strikeoutLog.filter((k) => k.team === team).length;
      expect(last.stats!.strikeouts).toEqual([struckOut(1), struckOut(0)]);
      expect(last.stats!.final).toBe(true);
    }
  });
});
