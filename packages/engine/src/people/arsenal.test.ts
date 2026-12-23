import { describe, expect, it } from "vitest";

import type { PitchKind, Player } from "../contract";
import { testSetup } from "../testing";
import { arsenalOf, kindsOf } from "./index";

const [someone] = Object.values(testSetup(1).teams[0].players) as [Player];
const pitcher = (i: number, change: Partial<Player> = {}): Player => ({
  ...someone,
  ...{ name: `p${i}` },
  ...change,
});

describe("what a pitcher throws", () => {
  it("stays the same for good, whatever else about him changes", () => {
    for (let i = 0; i < 50; i++) {
      const ratings = { ...someone.ratings, velocity: 20, stamina: -10 };
      const later = pitcher(i, { id: "elsewhere", condition: 0.4, ratings });
      expect(arsenalOf(later)).toEqual(arsenalOf(pitcher(i)));
    }
  });

  it("is the same in every version of the engine", () => {
    // Change these and pitchers in every league lose the pitches they are known for.
    expect(["p1", "p2", "p3", "p4"].map((name) => kindsOf({ ...someone, name }).join(" "))).toEqual(
      [
        "sinker slider changeup",
        "fastball sinker cutter slider splitter",
        "sinker slider changeup",
        "fastball sinker splitter",
      ],
    );
  });

  it("is three to six pitches, with a fastball and something slower", () => {
    const has: Partial<Record<PitchKind, number>> = {};
    const many = 4000;
    for (let i = 0; i < many; i++) {
      const kinds = kindsOf(pitcher(i));
      expect(new Set(kinds).size).toBe(kinds.length);
      expect(kinds.length).toBeGreaterThanOrEqual(3);
      expect(kinds.length).toBeLessThanOrEqual(6);
      const { hard, soft } = arsenalOf(pitcher(i));
      expect(Math.min(hard.length, soft.length)).toBeGreaterThan(0);
      for (const kind of kinds) has[kind] = (has[kind] ?? 0) + 1 / many;
    }
    // Nobody has them all, and none is thrown by everyone.
    expect(Object.keys(has)).toHaveLength(7);
    expect(Math.max(...Object.values(has))).toBeLessThan(0.96);
    expect(Math.min(...Object.values(has))).toBeGreaterThan(0.12);
    expect(has.splitter).toBeLessThan(has.changeup!);
  });
});
