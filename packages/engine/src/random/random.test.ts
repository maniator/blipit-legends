import { describe, expect, it } from "vitest";

import { diceFor, draw, drawNormal } from ".";

describe("random draws", () => {
  it("gives the same number for the same key, whatever was drawn before", () => {
    const first = draw(7, [3, "swing", "p1"]);
    for (let i = 0; i < 100; i++) draw(7, [i, "other"]);
    expect(draw(7, [3, "swing", "p1"])).toBe(first);
  });

  it("is even and unrelated across neighboring seeds, pitches and purposes", () => {
    const n = 40_000;
    for (const key of [
      (i: number) => draw(i, [1, "a"]),
      (i: number) => draw(1, [i, "a"]),
      (i: number) => draw(1, [1, `p${i}`]),
    ]) {
      const bins = new Array<number>(20).fill(0);
      let together = 0;
      for (let i = 0; i < n; i++) {
        const x = key(i);
        bins[Math.floor(x * 20)]!++;
        together += (x - 0.5) * (key(i + 1) - 0.5);
      }
      const chi = bins.reduce((sum, b) => sum + (b - n / 20) ** 2 / (n / 20), 0);
      expect(chi).toBeLessThan(43.8); // 1 in 1,000 for 19 degrees of freedom
      expect(Math.abs((together / n) * 12)).toBeLessThan(0.02);
    }
  });

  it("does not confuse keys that spell the same letters", () => {
    expect(draw(1, ["ab", "c"])).not.toBe(draw(1, ["a", "bc"]));
  });

  it("draws a bell curve", () => {
    const xs = Array.from({ length: 40_000 }, (_, i) => drawNormal(5, [i]));
    const mean = xs.reduce((a, b) => a + b) / xs.length;
    const spread = Math.sqrt(xs.reduce((a, b) => a + (b - mean) ** 2, 0) / xs.length);
    expect(Math.abs(mean)).toBeLessThan(0.02);
    expect(Math.abs(spread - 1)).toBeLessThan(0.02);
    expect(diceFor(5, 2).normal("x")).toBe(drawNormal(5, [2, "x"]));
  });
});
