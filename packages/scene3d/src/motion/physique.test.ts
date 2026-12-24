import { describe, expect, it } from "vitest";

import { shapeOf } from "./physique";

describe("shapeOf", () => {
  it("uses a chosen weight to show a lighter or heavier body", () => {
    const body = { height: 183, bulk: 0, softness: 0.5 };
    const usual = shapeOf(body);
    const light = shapeOf({ ...body, weightKg: 60 });
    const heavy = shapeOf({ ...body, weightKg: 115 });
    expect(light.lean).toBeGreaterThan(usual.lean);
    expect(heavy.heavy).toBeGreaterThan(usual.heavy);
    expect(shapeOf({ ...body, weightKg: 85 })).toEqual(usual);
  });
});
