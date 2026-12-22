import { NEUTRAL_WEATHER } from "@feat/gameplay/context/ballInPlay";
import { AVERAGE_FIELDING, estimatedFielding } from "@shared/utils/fielding";
import { describe, expect, it } from "vitest";

import { startNewEngineGame } from "@test/helpers/newEngine";

import { setupFrom } from "./teams";

const state = startNewEngineGame().view();

describe("what the new engine is told before the first pitch", () => {
  it.each([
    ["out to center", 0, [0, -4.4704]],
    ["to the first-base side", 90, [4.4704, 0]],
    ["in from center", 180, [0, 4.4704]],
  ])("passes on a wind blowing %s", (_, windTowardDeg, [x, z]) => {
    const weather = { temperatureF: 77, windMph: 10, windTowardDeg };
    const { wind, celsius } = setupFrom({ ...state, weather }, 1).weather!;
    expect(wind[0]).toBeCloseTo(x);
    expect(wind[1]).toBeCloseTo(z);
    expect(celsius).toBeCloseTo(25);
  });

  it("leaves the weather out when the game has none", () => {
    expect(setupFrom({ ...state, weather: null }, 1)).not.toHaveProperty("weather");
    expect(setupFrom({ ...state, weather: NEUTRAL_WEATHER }, 1)).toHaveProperty("weather");
  });

  it("passes on the umpires", () => {
    const umpires = { plate: { name: "Pat" } } as unknown as typeof state.umpires;
    expect(setupFrom({ ...state, umpires }, 1).umpires).toBe(umpires);
  });

  it("rates gloves around an average player, by the player's own estimate until one is set", () => {
    const [away, home] = state.playerOverrides;
    const rated = {
      ...state,
      playerOverrides: [{ ...away, A1: { ...away.A1, fielding: 75 } }, home],
    };
    const { players } = setupFrom(rated as typeof state, 1).teams[0];
    expect(players.A1.ratings.fielding).toBe((75 - AVERAGE_FIELDING) / 2);
    expect(players.A2.ratings.fielding).toBe((estimatedFielding("A2") - AVERAGE_FIELDING) / 2);
  });

  it.each([
    [100, 20],
    [60, 0],
    [0, -20],
  ])("keeps a glove of %i within the engine's scale", (fielding, rating) => {
    const [away, home] = state.playerOverrides;
    const rated = { ...state, playerOverrides: [{ ...away, A1: { ...away.A1, fielding } }, home] };
    const { players } = setupFrom(rated as typeof state, 1).teams[0];
    expect(players.A1.ratings.fielding).toBe(rating);
  });
});
