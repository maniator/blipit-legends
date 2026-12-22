import type { Strategy } from "@feat/gameplay/context/index";
import { resolvePitch } from "@feat/gameplay/context/pitchResolutionPipeline";
import * as rngModule from "@shared/utils/rng";
import { afterEach, describe, expect, it, vi } from "vitest";

import { makeState } from "@test/testHelpers";

afterEach(() => vi.restoreAllMocks());

describe("resolvePitch — strategy and strikeouts", () => {
  /** A two-strike swing whose roll (22) sits between the contact and balanced whiff limits. */
  const twoStrikeSwing = (effectiveStrategy: Strategy) => {
    vi.spyOn(rngModule, "random").mockReturnValue(0.22);
    const dispatch = vi.fn();
    resolvePitch({
      currentState: makeState({ strikes: 2 }),
      effectiveStrategy,
      onePitchMod: "swing",
      dispatch,
    });
    return dispatch.mock.calls[0][0].type;
  };

  it("strikes out on Balanced but not on Contact, for the same roll", () => {
    expect(twoStrikeSwing("balanced")).toBe("strike");
    expect(twoStrikeSwing("contact")).not.toBe("strike");
  });
});
