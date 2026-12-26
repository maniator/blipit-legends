import { detectFieldingDecision } from "@feat/gameplay/context/fieldingDecision";
import type { State } from "@feat/gameplay/context/index";
import { DEFAULT_MANAGER_DECISION_VALUES } from "@feat/gameplay/context/managerDecisionValues";
import { detectDecision } from "@feat/gameplay/context/reducer";
import { describe, expect, it } from "vitest";

import { makeState } from "@test/testHelpers";

/** Away team at bat, one run up, runner on 2nd, two outs, 7th inning: a walk is available. */
const walkState = (overrides: Partial<State> = {}): State =>
  makeState({ baseLayout: [0, 1, 0], outs: 2, inning: 7, score: [3, 2], ...overrides });

describe("detectFieldingDecision — intentional walk", () => {
  it.each<[string, Partial<State>]>([
    ["runner on 2nd", {}],
    ["runner on 3rd", { baseLayout: [0, 0, 1] }],
    ["tied score", { score: [3, 3] }],
    ["defense ahead by 2", { score: [1, 3] }],
    ["home team at bat, one run up", { atBat: 1, score: [2, 3] }],
  ])("offers the walk: %s", (_label, overrides) => {
    expect(detectFieldingDecision(walkState(overrides))).toEqual({ kind: "ibb" });
  });

  it.each<[string, Partial<State>]>([
    ["before the 7th", { inning: 6 }],
    ["fewer than two outs", { outs: 1 }],
    ["first base occupied", { baseLayout: [1, 1, 0] }],
    ["nobody in scoring position", { baseLayout: [0, 0, 0] }],
    ["defense ahead by 3", { score: [0, 3] }],
    ["defense behind by 2", { score: [3, 1] }],
    ["home team at bat, two runs up", { atBat: 1, score: [1, 3] }],
    ["right after a walk", { suppressNextDecision: true }],
    ["game over", { gameOver: true }],
  ])("offers nothing: %s", (_label, overrides) => {
    expect(detectFieldingDecision(walkState(overrides))).toBeNull();
  });

  it("offers nothing when intentional walks are switched off", () => {
    const values = { ...DEFAULT_MANAGER_DECISION_VALUES, ibbEnabled: false };
    expect(detectFieldingDecision(walkState(), values)).toBeNull();
  });

  it("is never offered to the batting side", () => {
    expect(detectDecision(walkState(), "balanced", true)).toBeNull();
  });
});
