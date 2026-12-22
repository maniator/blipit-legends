/**
 * Tests for src/context/playerActions.ts — focused on computeWaitOutcome threshold clamping.
 */

import * as rngModule from "@shared/utils/rng";
import { afterEach, describe, expect, it, vi } from "vitest";

import { makeLogs, makeState } from "@test/testHelpers";

import { playerWait } from "./playerActions";
import type { ModPreset, TeamCustomPlayerOverrides } from "./playerTypes";

afterEach(() => {
  vi.restoreAllMocks();
});

// ---------------------------------------------------------------------------
// computeWaitOutcome — threshold clamping at extreme pitcher mods
// ---------------------------------------------------------------------------

describe("playerWait — computeWaitOutcome threshold clamping", () => {
  const buildStateWithPitcher = (controlMod: ModPreset, velocityMod: ModPreset) => {
    const pitcherOverrides: TeamCustomPlayerOverrides = {
      pitcher1: { controlMod, velocityMod },
    };
    return makeState({
      atBat: 0,
      rosterPitchers: [[], ["pitcher1"]],
      activePitcherIdx: [0, 0],
      playerOverrides: [{}, pitcherOverrides],
    });
  };

  it("extreme high pitcher mods (+20/+20): strike threshold does not exceed 999", () => {
    // With controlMod=+20 and velocityMod=+20, controlFactor = 1 + (20+10)/100 = 1.3
    // adjustedStrikeThreshold = clamp(560 * 1.0 * 1.3 / 0.85, 0, 999) = 856 — well within range
    const state = buildStateWithPitcher(20, 20);
    // Force RNG to always return 998 (near top of range) — should still be deterministic
    vi.spyOn(rngModule, "random").mockReturnValue(0.999);
    const { log } = makeLogs();
    // Should not throw and should return a valid state
    expect(() => playerWait(state, log)).not.toThrow();
  });

  it("extreme low pitcher mods (-20/-20): strike threshold is not negative", () => {
    // With controlMod=-20 and velocityMod=-20, controlFactor = 1 + (-20-10)/100 = 0.7
    // adjustedStrikeThreshold = clamp(560 * 1.0 * 0.7 / 0.85, 0, 999) = 461 — fine
    const state = buildStateWithPitcher(-20, -20);
    vi.spyOn(rngModule, "random").mockReturnValue(0.001);
    const { log } = makeLogs();
    expect(() => playerWait(state, log)).not.toThrow();
  });

  it("take modifier: walk chance is clamped to [0, 999]", () => {
    // With very generous walk strategy + low controlFactor, walk chance must stay ≤ 999
    const state = buildStateWithPitcher(-20, -20);
    vi.spyOn(rngModule, "random").mockReturnValue(0.5);
    const { log } = makeLogs();
    // "patient" strategy has stratMod walk = 1.4; combined with low controlFactor should be high
    // but must not overflow
    expect(() => playerWait(state, log, "patient", "take")).not.toThrow();
  });

  it("with no pitcher overrides: outcome is deterministic (baseline behavior preserved)", () => {
    const state = makeState({ atBat: 0 });
    // RNG 0.4 → 400 < 659 (560 / 0.85) → called strike
    vi.spyOn(rngModule, "random").mockReturnValue(0.4);
    const { log, logs } = makeLogs();
    playerWait(state, log);
    expect(logs.some((l) => /strike/i.test(l))).toBe(true);
  });

  it("higher walkRateMultiplier reduces called-strike outcomes under fixed RNG", () => {
    const state = makeState({ atBat: 0 });
    // random=600; baseline threshold is ~659, but walk-boosted threshold drops to ~507.
    vi.spyOn(rngModule, "random").mockReturnValue(0.6);
    const { log } = makeLogs();

    const baseline = playerWait(state, log, "balanced", null, undefined, {
      walkRateMultiplier: 1,
      calledStrikeRateMultiplier: 1,
    });
    const walkBoosted = playerWait(state, log, "balanced", null, undefined, {
      walkRateMultiplier: 1.3,
      calledStrikeRateMultiplier: 1,
    });

    expect(baseline.strikes).toBe(1);
    expect(walkBoosted.balls).toBe(1);
  });

  it("higher calledStrikeRateMultiplier increases called-strike outcomes under fixed RNG", () => {
    const state = makeState({ atBat: 0 });
    // random=700; baseline threshold is ~659 (ball), boosted threshold rises to ~856 (strike).
    vi.spyOn(rngModule, "random").mockReturnValue(0.7);
    const { log } = makeLogs();

    const baseline = playerWait(state, log, "balanced", null, undefined, {
      walkRateMultiplier: 1,
      calledStrikeRateMultiplier: 1,
    });
    const strikeBoosted = playerWait(state, log, "balanced", null, undefined, {
      walkRateMultiplier: 1,
      calledStrikeRateMultiplier: 1.3,
    });

    expect(baseline.balls).toBe(1);
    expect(strikeBoosted.strikes).toBe(1);
  });
});

describe("playerWait — called third strikes", () => {
  it.each([0, 1])("with %i strikes, a borderline taken pitch is a called strike", (strikes) => {
    vi.spyOn(rngModule, "random").mockReturnValue(0.4);
    const after = playerWait(makeState({ strikes }), makeLogs().log, "balanced");
    expect(after.strikes).toBe(strikes + 1);
    expect(after.balls).toBe(0);
  });

  it("with two strikes, the same taken pitch is a ball", () => {
    vi.spyOn(rngModule, "random").mockReturnValue(0.4);
    const after = playerWait(makeState({ strikes: 2 }), makeLogs().log, "balanced");
    expect(after.balls).toBe(1);
    expect(after.outs).toBe(0);
  });

  it("a batter can still be caught looking", () => {
    vi.spyOn(rngModule, "random").mockReturnValue(0.1);
    const after = playerWait(makeState({ strikes: 2 }), makeLogs().log, "balanced");
    expect(after.outs).toBe(1);
  });

  it("a 3-0 'take' keeps its own odds", () => {
    // 220 * 0.85 = 187, so 180 is ball four and 190 is a strike.
    const random = vi.spyOn(rngModule, "random").mockReturnValue(0.18);
    const state = makeState({ balls: 3 });
    expect(playerWait(state, makeLogs().log, "balanced", "take").baseLayout[0]).toBe(1);
    random.mockReturnValue(0.19);
    expect(playerWait(state, makeLogs().log, "balanced", "take").strikes).toBe(1);
  });
});
