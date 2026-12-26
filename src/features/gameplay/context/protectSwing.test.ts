import * as rngModule from "@shared/utils/rng";
import { afterEach, describe, expect, it, vi } from "vitest";

import { makeState } from "@test/testHelpers";

import type { OnePitchModifier } from "./decisionTypes";
import type { GameAction } from "./gameStateTypes";
import { resolvePitch } from "./pitchResolutionPipeline";

afterEach(() => {
  vi.restoreAllMocks();
});

/** Resolves an 0-2 pitch the batter swings at, with a fixed swing-outcome roll (0-99). */
const swingAt02 = (onePitchMod: OnePitchModifier, outcomeRoll: number): GameAction["type"] => {
  vi.spyOn(rngModule, "random")
    .mockReturnValue(0)
    .mockReturnValueOnce(0) // pitch type
    .mockReturnValueOnce(0) // swing decision: always swings
    .mockReturnValueOnce(outcomeRoll / 100);
  const dispatch = vi.fn<(action: GameAction) => void>();
  resolvePitch({
    currentState: makeState({ strikes: 2 }),
    effectiveStrategy: "balanced",
    onePitchMod,
    dispatch,
  });
  return dispatch.mock.calls[0][0].type;
};

describe("resolvePitch: the 0-2 Protect decision", () => {
  it("fouls off a pitch that a normal swing misses", () => {
    expect(swingAt02(null, 25)).toBe("strike");
    expect(swingAt02("protect", 25)).toBe("foul");
  });

  it("puts a pitch in play that a normal swing fouls off", () => {
    expect(swingAt02(null, 62)).toBe("foul");
    expect(swingAt02("protect", 62)).toBe("hit");
  });
});
