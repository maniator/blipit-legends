import { afterEach, describe, expect, it, vi } from "vitest";

import { startNewEngineGame } from "@test/helpers/newEngine";

import {
  followEngineLink,
  isEngineTrial,
  isNewEngineOn,
  NEW_ENGINE_KEY,
  readableSeed,
} from "./switch";

const seedOf = (text: string) => parseInt(readableSeed(text), 36);

const blocked = () => {
  throw new Error("blocked");
};
const BLOCKED_STORAGE = { getItem: blocked, setItem: blocked, removeItem: blocked };

describe("the switch for the new engine", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it("is off unless it was turned on", () => {
    expect(isNewEngineOn()).toBe(false);
    localStorage.setItem(NEW_ENGINE_KEY, "1");
    expect(isNewEngineOn()).toBe(true);
  });

  it("is off where the browser keeps nothing", () => {
    localStorage.setItem(NEW_ENGINE_KEY, "1");
    vi.stubGlobal("localStorage", BLOCKED_STORAGE);
    expect(isNewEngineOn()).toBe(false);
  });
});

describe("the link that turns the new engine on", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
    window.history.replaceState(null, "", "/");
  });
  const open = (address: string) => {
    window.history.replaceState({ idx: 0 }, "", address);
    followEngineLink();
    return window.location.pathname + window.location.search + window.location.hash;
  };

  it("turns it on, stays on without the link, and is turned off by the other link", () => {
    expect(open("/exhibition/new?engine=new&a=1#b")).toBe("/exhibition/new?a=1#b");
    expect(window.history.state).toEqual({ idx: 0 });
    expect([isNewEngineOn(), isEngineTrial()]).toEqual([true, true]);
    open("/");
    expect(isEngineTrial()).toBe(true);
    expect(open("/?engine=today")).toBe("/");
    expect([isNewEngineOn(), isEngineTrial()]).toEqual([false, false]);
  });

  it.each(["/", "/?engine=", "/?engine=fast"])("does nothing for %s", (address) => {
    expect(open(address)).toBe(address);
    expect(isNewEngineOn()).toBe(false);
  });

  it("leaves today's engine on where the browser keeps nothing", () => {
    vi.stubGlobal("localStorage", BLOCKED_STORAGE);
    expect(open("/?engine=new")).toBe("/");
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
