import { BATTING_POSITIONS } from "@blipit/league";
import { describe, expect, it } from "vitest";

import { DEMO_TEAMS } from "./demoTeams";

/** Who can take over at a spot: whoever plays there, or somebody from a harder one beside it. */
const COVERED_BY: Record<string, string[]> = {
  ...{ C: ["C"], "1B": ["1B"], "2B": ["2B", "SS"], "3B": ["3B", "SS"], SS: ["SS"] },
  ...{ LF: ["LF", "CF"], CF: ["CF"], RF: ["RF", "CF"] },
};

describe.each(DEMO_TEAMS)("$city $name", ({ lineup, bench, pitchers }) => {
  const everyone = [...lineup, ...bench, ...pitchers];

  it("has the 26 players of a real team, all with names of their own", () => {
    expect([lineup.length, bench.length, pitchers.length]).toEqual([9, 4, 13]);
    expect(new Set(everyone.map(({ name }) => name)).size).toBe(26);
  });

  it("has five starters and eight relievers, some of them left-handed", () => {
    for (const [role, count] of [
      ["SP", 5],
      ["RP", 8],
    ] as const) {
      const staff = pitchers.filter((p) => p.role === "pitcher" && p.pitchingRole === role);
      expect(staff).toHaveLength(count);
      expect(staff.every(({ position }) => position === role)).toBe(true);
      expect(staff.some(({ handedness }) => handedness === "L")).toBe(true);
    }
  });

  it("has one starter at every position, and somebody on the bench who can take over", () => {
    expect(lineup.map(({ position }) => position).sort()).toEqual([...BATTING_POSITIONS].sort());
    const spare = bench.map(({ position }) => position);
    for (const [spot, substitutes] of Object.entries(COVERED_BY))
      expect(
        substitutes.some((position) => spare.includes(position)),
        spot,
      ).toBe(true);
  });

  it("keeps everybody within the limits of the team editor", () => {
    for (const player of everyone) {
      const { contact, power, speed } = player.batting!;
      expect(contact + power + speed).toBeLessThanOrEqual(150);
      if (player.role !== "pitcher") continue;
      const { velocity, control, movement } = player.pitching!;
      expect(velocity + control + movement).toBeLessThanOrEqual(160);
    }
  });
});
