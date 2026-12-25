import { describe, expect, it } from "vitest";

import { BALL_RADIUS } from "./geometry";
import { pitchPoint, zoneBox } from "./strikeZone";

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

  it("draws a box as wide as the plate and taller than wide, by the hitter's height", () => {
    for (const metres of [1.75, 1.83, 1.93]) {
      const { left, right, top, bottom } = zoneBox(metres / 1.83);
      expect(right - left).toBeCloseTo(17 * 0.0254, 3);
      expect(top).toBeCloseTo(0.535 * metres, 3);
      expect(bottom).toBeCloseTo(0.27 * metres, 3);
      expect(top - bottom).toBeGreaterThan((right - left) * 1.07);
    }
  });

  it("never puts a pitch under the ground", () => {
    expect(pitchPoint({ x: 0, y: -9 }, 1, 0)[1]).toBeGreaterThan(BALL_RADIUS);
  });
});
