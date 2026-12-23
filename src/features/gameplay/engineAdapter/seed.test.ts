import { describe, expect, it } from "vitest";

import { startNewEngineGame } from "@test/helpers/newEngine";

import { readableSeed } from "./seed";

const seedOf = (text: string) => parseInt(readableSeed(text), 36);

describe("seeds", () => {
  it.each(["9ix", " 9IX ", "1z141z3", "0", ""])("keeps %j, which the app made itself", (seed) => {
    expect(readableSeed(seed)).toBe(seed.trim().toLowerCase());
  });

  it("makes any other text a seed of its own, always the same one", () => {
    const texts = [
      "review-1",
      "review-2",
      "review 1",
      "yankees-red-sox",
      "zzzzzzz",
      "worldseries2026",
      "worldseries2027",
      "a".repeat(300),
      "b".repeat(300),
      "-5",
      "5",
      "⚾",
    ];
    const seeds = texts.map(seedOf);
    expect(new Set(seeds).size).toBe(texts.length);
    for (const seed of seeds) {
      expect(Number.isInteger(seed)).toBe(true);
      expect(seed).toBeLessThan(2 ** 32);
    }
    expect(texts.map(seedOf)).toEqual(seeds);
  });

  it("plays review-1 and review-2 as two different games", () => {
    const [one, two] = ["review-1", "review-2"].map((text) => {
      const game = startNewEngineGame(seedOf(text));
      for (let i = 0; i < 60; i++) game.pitch();
      return game.log;
    });
    expect(one).not.toEqual(two);
  });
});
