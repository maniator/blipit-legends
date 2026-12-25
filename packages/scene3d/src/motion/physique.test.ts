import { drawKit } from "@blipit/league";
import { describe, expect, it } from "vitest";

import { shapeOf } from "./physique";

describe("shapeOf", () => {
  it("uses build and softness for the shape, and height for its scale", () => {
    const body = { height: 183, bulk: 0, softness: 0.5 };
    const usual = shapeOf(body);
    expect(shapeOf({ ...body, bulk: -1 }).lean).toBeGreaterThan(usual.lean);
    expect(shapeOf({ ...body, bulk: 1 }).heavy).toBeGreaterThan(usual.heavy);
    expect(shapeOf({ ...body, bulk: 1, softness: 0.8 }).heavy).toBeGreaterThan(
      shapeOf({ ...body, bulk: 1, softness: 0.2 }).heavy,
    );
    expect(shapeOf({ ...body, height: 201 }).height).toBeGreaterThan(usual.height);
  });

  it("ignores legacy weight on saved looks and procedural bodies", () => {
    const body = { height: 183, bulk: 0.7, softness: 0.5 };
    const look = {
      ...drawKit("player"),
      ...body,
      face: "sports-male-02",
      tint: 1,
      beard: { goatee: 0, full: 0, scruff: 0 },
    };
    for (const weightKg of [60, 85, 115]) {
      const weightedBody = { ...body, weightKg };
      const weightedLook = { ...look, weightKg };
      expect(shapeOf(weightedBody)).toEqual(shapeOf(body));
      expect(shapeOf(weightedLook)).toEqual(shapeOf(look));
    }
  });
});
