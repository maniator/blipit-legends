import { MOUND_HEIGHT, RUBBER_DISTANCE } from "@feat/broadcast/field/geometry";
import { describe, expect, it } from "vitest";

import { groundHeight, MOUND_CENTRE_Z, MOUND_RADIUS } from "./groundShader";

describe("groundHeight", () => {
  it("is level everywhere but the mound", () => {
    expect(groundHeight(0, 0)).toBe(0);
    expect(groundHeight(20, -20)).toBe(0);
    expect(groundHeight(0, MOUND_CENTRE_Z + MOUND_RADIUS + 0.01)).toBe(0);
  });

  it("is regulation height at the rubber and falls smoothly to the grass", () => {
    expect(groundHeight(0, -RUBBER_DISTANCE)).toBeCloseTo(MOUND_HEIGHT, 5);
    let last = MOUND_HEIGHT;
    for (let z = -RUBBER_DISTANCE; z < MOUND_CENTRE_Z + MOUND_RADIUS; z += 0.02) {
      const y = groundHeight(0, z);
      expect(y).toBeLessThanOrEqual(last + 1e-9);
      expect(last - y).toBeLessThan(0.01);
      last = y;
    }
    expect(last).toBeLessThan(0.01);
  });
});
