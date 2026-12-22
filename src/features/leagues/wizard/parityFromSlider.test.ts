import { type AutogenParity, generateLeagueTeams } from "@feat/league/autogen/generateLeagueTeams";
import { describe, expect, it } from "vitest";

import { parityFromSlider } from "./parityFromSlider";
import { makeInitialState } from "./wizardReducer";

/** Average gap between the best and the worst team's batting, over many leagues. */
const gapBetweenTeams = (parity: AutogenParity) => {
  const gaps = Array.from({ length: 40 }, (_, i) => {
    const teams = generateLeagueTeams({
      count: 8,
      theme: "classic",
      parity,
      masterSeed: `gap-${i}`,
      autogenSubSeed: "a",
      rosterMinimums: { lineup: 9, bench: 3, startingPitchers: 5, reliefPitchers: 3 },
    });
    const totals = teams.map(({ roster }) =>
      roster.lineup.reduce((sum, { batting }) => sum + batting!.contact + batting!.power, 0),
    );
    return Math.max(...totals) - Math.min(...totals);
  });
  return gaps.reduce((a, b) => a + b, 0) / gaps.length;
};

describe("parityFromSlider", () => {
  it.each([
    [0, "random"],
    [25, "random"],
    [26, "mixed"],
    [49, "mixed"],
    [50, "balanced"],
    [75, "balanced"],
    [76, "balanced"],
    [100, "balanced"],
  ] as const)("turns %i into %s", (value, parity) => {
    expect(parityFromSlider(value)).toBe(parity);
  });

  it("starts at balanced", () => {
    expect(parityFromSlider(makeInitialState().autogenParity)).toBe("balanced");
  });

  it("never makes the teams less even further to the right", () => {
    const gaps = [0, 40, 50, 100].map((value) => gapBetweenTeams(parityFromSlider(value)));
    expect(gaps[1]).toBeLessThan(gaps[0]);
    expect(gaps[2]).toBeLessThan(gaps[1]);
    expect(gaps[3]).toBe(gaps[2]);
  });
});
