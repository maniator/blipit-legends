import { describe, expect, it } from "vitest";

import { distanceToWall, WARNING_TRACK_WIDTH } from "../renderer/ballpark/layout";
import { coachSpot, distance, dugoutDoor, HOME, onDeckSpot } from "./geometry";
import { fieldLogoPoint } from "./logos";

const FT = 0.3048;
const HALVES = [-0.5, -0.25, 0, 0.25, 0.5];
const SPOTS = (["first", "third"] as const).flatMap((side) =>
  HALVES.flatMap((right) =>
    HALVES.map(
      (up) =>
        ({ team: side === "first" ? 1 : 0, at: fieldLogoPoint(side, { right, up }) }) as const,
    ),
  ),
);

describe("the logos beside home plate", () => {
  it("lie in foul ground, off the dirt around the plate and along the base lines", () => {
    for (const { at } of SPOTS) {
      expect(distance(at, HOME)).toBeGreaterThan(13 * FT + 1);
      const outside = (Math.abs(at[0]) + at[1]) * Math.SQRT1_2;
      expect(outside).toBeGreaterThan(3.2 * FT + 0.4);
    }
  });

  it("stay clear of the warning track, the on-deck circles, the coaches and the dugout doors", () => {
    for (const { team, at } of SPOTS) {
      expect(distanceToWall(...at)).toBeGreaterThan(WARNING_TRACK_WIDTH + 1);
      expect(distance(at, onDeckSpot(team))).toBeGreaterThan(1.8);
      expect(distance(at, coachSpot(team === 1 ? "first" : "third"))).toBeGreaterThan(4);
      expect(distance(at, dugoutDoor(team, "plate").outside)).toBeGreaterThan(5);
    }
  });

  it("read from behind the plate: right is to the right, and up is away", () => {
    for (const side of ["first", "third"] as const) {
      const [middle, right, up] = [
        { right: 0, up: 0 },
        { right: 0.5, up: 0 },
        { right: 0, up: 0.5 },
      ].map((spot) => fieldLogoPoint(side, spot));
      expect(right[0]).toBeGreaterThan(middle[0]);
      expect(up[1]).toBeLessThan(middle[1]);
    }
  });

  it("are the same distance from the plate", () => {
    const [first, third] = (["first", "third"] as const).map((side) =>
      fieldLogoPoint(side, { right: 0, up: 0 }),
    );
    expect(first[0]).toBeCloseTo(-third[0]);
    expect(first[1]).toBeCloseTo(third[1]);
  });
});
