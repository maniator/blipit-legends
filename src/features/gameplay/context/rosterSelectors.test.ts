import { describe, expect, it } from "vitest";

import { createFreshGameState } from "./initialState";
import { resolveBatterPlayerId } from "./resolveBatterPlayerId";
import {
  configuredPitcherId,
  resolveConfiguredGameMatchup,
  resolveGameLineup,
  resolveGameMatchup,
  resolveGamePitcherId,
  resolveGamePlayer,
  resolveGameSlotPosition,
  resolveGameThrowingSide,
} from "./rosterSelectors";

describe("canonical game roster selectors", () => {
  it("uses the game lineup and active pitcher identity, not a live roster", () => {
    const state = createFreshGameState(["Away", "Home"]);
    state.lineupOrder = [["b1", "b2"], ["c1"]];
    state.rosterPitchers = [[], ["starter", "relief"]];
    state.activePitcherIdx = [0, 1];
    state.batterIndex = [1, 0];
    state.handednessByTeam = [{ b2: "S" }, { relief: "L" }];
    state.playerOverrides[0].b2 = { nickname: "Avery", handedness: "L", position: "SS" };
    state.lineupPositions[0] = ["C", "2B"];
    expect(resolveGameLineup(state, 0)).toEqual(["b1", "b2"]);
    expect(configuredPitcherId(state, 1)).toBe("relief");
    expect(resolveGamePitcherId(state, 1)).toBe("relief");
    expect(resolveGameMatchup(state)).toMatchObject({
      batterId: "b2",
      pitcherId: "relief",
      batterHandedness: "S",
      pitcherHandedness: "L",
      effectiveBatterSide: "R",
    });
    expect(resolveGamePlayer(state, 0, "b2")).toMatchObject({ name: "Avery", position: "SS" });
    expect(resolveGameSlotPosition(state, 0, 1)).toBe("2B");
    expect(resolveGameThrowingSide(state, 1, "relief")).toBe("L");
  });

  it("uses canonical generated fallback and legacy pitch handedness rules", () => {
    const state = createFreshGameState(["Away Team", "Home Team"]);
    expect(resolveGameLineup(state, 0)).toHaveLength(9);
    expect(resolveGameLineup(state, 0, ["legacy-custom-id"])).toEqual(["legacy-custom-id"]);
    expect(resolveGameLineup(state, 0, [])).toEqual([]);
    expect(resolveConfiguredGameMatchup(state)).toMatchObject({
      configuredBatterId: undefined,
      configuredPitcherId: undefined,
      batterHandedness: "R",
      pitcherHandedness: "R",
    });
    expect(resolveGameMatchup(state)).toMatchObject({
      batterId: resolveBatterPlayerId(state, 0, 0),
      pitcherId: "home_team_p0",
      batterHandedness: "R",
      pitcherHandedness: "R",
    });
    expect(configuredPitcherId(state, 1)).toBeUndefined();
    expect(resolveGameSlotPosition(state, 0, 0)).toBe("C");
    state.batterIndex = [99, 0];
    expect(resolveGameMatchup(state).batterId).toBe(resolveBatterPlayerId(state, 0, 99));
  });

  it("uses natural position only when saved slot is unknown", () => {
    const state = createFreshGameState(["A", "B"]);
    state.lineupOrder[0] = ["new-player"];
    state.playerOverrides[0]["new-player"] = { position: "RF", nickname: "New Player" };
    expect(resolveGameSlotPosition(state, 0, 0)).toBe("RF");
    state.lineupPositions[0] = ["SS"];
    expect(resolveGameSlotPosition(state, 0, 0)).toBe("SS");
    expect(resolveGameSlotPosition(state, 0, 2)).toBeUndefined();
  });
});
