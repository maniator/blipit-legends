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
    expect(players.A1.ratings.fielding).toBe((75 - AVERAGE_FIELDING) / 3);
    expect(players.A2.ratings.fielding).toBe((estimatedFielding("A2") - AVERAGE_FIELDING) / 3);
  });

  it("puts every other rating on the same scale, unrounded where the team has the numbers", () => {
    const [away, home] = state.playerOverrides;
    const stats = { contact: 48, power: 87, speed: 60, stamina: 54 };
    const rated = {
      ...state,
      playerOverrides: [{ ...away, A1: { ...away.A1, contactMod: -10, stats } }, home],
    };
    const { ratings } = setupFrom(rated as typeof state, 1).teams[0].players.A1;
    expect(ratings).toMatchObject({ contact: -4, power: 9, speed: 0, stamina: -2, velocity: 0 });
  });

  it("reads a preset as points above average when that is all there is", () => {
    const { players } = setupFrom(state, 1).teams[0];
    expect(state.playerOverrides[0].A1).toMatchObject({ contactMod: -10 });
    expect(players.A1.ratings.contact).toBeCloseTo(-10 / 3);
  });
});
