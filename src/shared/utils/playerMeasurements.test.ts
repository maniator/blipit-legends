import { describe, expect, it } from "vitest";

import { defaultPlayerWeightLb, KG_PER_POUND, playerWeightKg } from "./playerMeasurements";

describe("playerWeightKg", () => {
  it("uses height, build and muscle definition without depending on a saved weight", () => {
    const body = { height: 183, bulk: 0, softness: 0.4 };
    expect(playerWeightKg(body)).toBeCloseTo(85);
    expect(playerWeightKg({ ...body, weightKg: 150 })).toBe(playerWeightKg(body));
    expect(playerWeightKg({ ...body, height: 195 })!).toBeGreaterThan(playerWeightKg(body)!);
    expect(playerWeightKg({ ...body, bulk: 1 })!).toBeGreaterThan(playerWeightKg(body)!);
    expect(playerWeightKg({ ...body, softness: 0.8 })!).toBeGreaterThan(playerWeightKg(body)!);
  });

  it("keeps all supported height and body extremes within player weight limits", () => {
    for (const height of [160, 183, 215]) {
      for (const bulk of [-1, 0, 1]) {
        for (const softness of [0, 0.4, 0.8]) {
          expect(playerWeightKg({ height, bulk, softness })).toBeGreaterThanOrEqual(45);
          expect(playerWeightKg({ height, bulk, softness })).toBeLessThanOrEqual(180);
        }
      }
    }
  });

  it("preserves old snapshots and handles missing or invalid values", () => {
    expect(playerWeightKg({ height: 183, weightKg: 100 })).toBe(100);
    expect(playerWeightKg({ height: 183 })).toBe(defaultPlayerWeightLb(183) * KG_PER_POUND);
    expect(playerWeightKg({ height: NaN, weightKg: 100 })).toBe(100);
    expect(playerWeightKg({ height: NaN, weightKg: Infinity })).toBeUndefined();
    expect(playerWeightKg({ height: 183, bulk: Infinity, softness: 0.4, weightKg: 100 })).toBe(100);
    expect(playerWeightKg({ height: 183, bulk: 100, softness: 100 })).toBe(
      playerWeightKg({ height: 183, bulk: 1, softness: 0.8 }),
    );
  });
});
