import { describe, expect, it } from "vitest";

import { BALL_RADIUS } from "./geometry";
import { pitchPoint } from "./strikeZone";

describe("pitchPoint", () => {
  it("puts the middle of the zone over the plate, between the knees and the chest", () => {
    const [x, y, z] = pitchPoint({ x: 0, y: 0 }, 1, -0.5);
    expect(x).toBe(0);
    expect(y).toBeCloseTo(0.737, 3);
    expect(z).toBe(-0.5);
  });

  it("sends positive x to the first-base side and positive y up", () => {
    const middle = pitchPoint({ x: 0, y: 0 }, 1, 0);
    const corner = pitchPoint({ x: 1, y: 1 }, 1, 0);
    expect(corner[0]).toBeCloseTo(0.253, 3);
    expect(corner[1]).toBeGreaterThan(middle[1]);
  });

  it("gives a taller batter a taller zone, no wider", () => {
    const height = (scale: number) =>
      pitchPoint({ x: 1, y: 1 }, scale, 0)[1] - pitchPoint({ x: 1, y: -1 }, scale, 0)[1];
    expect(height(1.05)).toBeGreaterThan(height(0.95));
    expect(pitchPoint({ x: 1, y: 0 }, 1.05, 0)[0]).toBe(pitchPoint({ x: 1, y: 0 }, 0.95, 0)[0]);
  });

  it("never puts a pitch under the ground", () => {
    expect(pitchPoint({ x: 0, y: -9 }, 1, 0)[1]).toBeGreaterThan(BALL_RADIUS);
  });
});
