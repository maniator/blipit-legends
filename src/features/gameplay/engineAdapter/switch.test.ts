import { afterEach, describe, expect, it, vi } from "vitest";

import { startNewEngineGame } from "@test/helpers/newEngine";

import { isNewEngineOn, NEW_ENGINE_KEY, readableSeed } from "./switch";

const seedOf = (text: string) => parseInt(readableSeed(text), 36);

describe("the switch for the new engine", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it("is off unless it was turned on", () => {
    expect(isNewEngineOn()).toBe(false);
    localStorage.setItem(NEW_ENGINE_KEY, "1");
    expect(isNewEngineOn()).toBe(true);
  });

  it("is off where the browser keeps nothing", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(isNewEngineOn()).toBe(false);
  });
});

describe("seeds", () => {
  it.each(["9ix", " 9IX ", "1z141z3", "0", ""])("keeps %j, which the app made itself", (seed) => {
    expect(readableSeed(seed)).toBe(seed.trim().toLowerCase());
  });

  it("makes any other text a seed of its own, always the same one", () => {
    const texts = ["review-1", "review-2", "review 1", "yankees-red-sox", "zzzzzzz", "⚾"];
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
