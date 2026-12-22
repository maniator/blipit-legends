import { describe, expect, it } from "vitest";

import { findPitchersOfRecord, type PitcherAppearance } from "./pitchersOfRecord";

const pitched = (playerId: string, outsPitched: number, runsAllowed = 0): PitcherAppearance => ({
  playerId,
  outsPitched,
  runsAllowed,
});

const NO_RUNS = Array<number>(9).fill(0);
const runsIn = (runs: Record<number, number>) => NO_RUNS.map((_, i) => runs[i + 1] ?? 0);

describe("findPitchersOfRecord", () => {
  it("gives a complete game its winner and loser", () => {
    expect(
      findPitchersOfRecord({
        lineScore: [runsIn({ 1: 2 }), runsIn({ 4: 1 })],
        pitchers: [[pitched("away", 27, 1)], [pitched("home", 27, 2)]],
      }),
    ).toEqual({ winnerId: "away", loserId: "home" });
  });

  it("gives the win to the pitcher who was in when his team went ahead for good", () => {
    // Tied 1-1 until the home team scores in the 8th, after a reliever pitched the top of it.
    expect(
      findPitchersOfRecord({
        lineScore: [runsIn({ 2: 1 }), runsIn({ 3: 1, 8: 1 })],
        pitchers: [
          [pitched("away-starter", 18, 1), pitched("away-reliever", 6, 1)],
          [pitched("starter", 21, 1), pitched("eighth", 3), pitched("closer", 3)],
        ],
      }),
    ).toEqual({ winnerId: "eighth", loserId: "away-reliever" });
  });

  it("charges the pitcher who gave up the go-ahead run, not the ones around him", () => {
    // The away team turns a 3-1 deficit into a 5-3 win: runs 4 and 5 come off the second reliever.
    expect(
      findPitchersOfRecord({
        lineScore: [runsIn({ 1: 1, 7: 4 }), runsIn({ 2: 3 })],
        pitchers: [
          [pitched("winner", 18, 3), pitched("last", 9)],
          [pitched("starter", 18, 1), pitched("first", 1, 2), pitched("second", 8, 2)],
        ],
      }),
    ).toEqual({ winnerId: "winner", loserId: "second" });
  });

  it("doesn't let a starter win with fewer than five innings", () => {
    expect(
      findPitchersOfRecord({
        lineScore: [runsIn({ 1: 4 }), NO_RUNS],
        pitchers: [
          [pitched("starter", 14), pitched("short", 4), pitched("long", 9)],
          [pitched("home", 27, 4)],
        ],
      })?.winnerId,
    ).toBe("long");
  });

  it("settles a walk-off win", () => {
    expect(
      findPitchersOfRecord({
        lineScore: [runsIn({ 1: 1 }), runsIn({ 9: 2 })],
        pitchers: [
          [pitched("away-starter", 24), pitched("closer", 1, 2)],
          [pitched("starter", 24, 1), pitched("ninth", 3)],
        ],
      }),
    ).toEqual({ winnerId: "ninth", loserId: "closer" });
  });

  it.each([
    ["runs", [pitched("away", 27, 0)], [pitched("home", 27, 2)]],
    ["outs", [pitched("away", 27, 1)], [pitched("home", 20, 2)]],
    ["pitchers", [], []],
  ])("names nobody when the %s don't add up", (_, away, home) => {
    expect(
      findPitchersOfRecord({
        lineScore: [runsIn({ 1: 2 }), runsIn({ 4: 1 })],
        pitchers: [away, home],
      }),
    ).toBeNull();
  });
});
