import { describe, expect, it } from "vitest";

import { atan2, clamp, cos, exp, hypot, log, radians, sin } from ".";

const range = (low: number, high: number, n: number) =>
  Array.from({ length: n + 1 }, (_, i) => low + ((high - low) * i) / n);

describe("engine math", () => {
  it("agrees with the built-in functions far beyond what a play needs", () => {
    for (const x of range(-20, 20, 4001)) {
      expect(Math.abs(sin(x) - Math.sin(x))).toBeLessThan(1e-12);
      expect(Math.abs(cos(x) - Math.cos(x))).toBeLessThan(1e-12);
      expect(Math.abs(exp(x) / Math.exp(x) - 1)).toBeLessThan(1e-12);
    }
    for (const x of range(1e-6, 500, 4001))
      expect(Math.abs(log(x) - Math.log(x))).toBeLessThan(1e-12);
    for (const a of range(-3.14, 3.14, 2001))
      for (const r of [0.001, 1, 130])
        expect(Math.abs(atan2(r * Math.sin(a), r * Math.cos(a)) - a)).toBeLessThan(1e-12);
  });

  it("handles the edges", () => {
    expect(atan2(0, 0)).toBe(0);
    expect(atan2(0, -1)).toBeCloseTo(Math.PI);
    expect(exp(1000)).toBe(Infinity);
    expect(exp(-1000)).toBe(0);
    expect(log(0)).toBe(-Infinity);
    expect(log(-1)).toBeNaN();
    expect(log(Infinity)).toBe(Infinity);
    expect(hypot(3, 4)).toBe(5);
    expect(clamp(5, 0, 1)).toBe(1);
    expect(radians(180)).toBeCloseTo(Math.PI);
  });
});
