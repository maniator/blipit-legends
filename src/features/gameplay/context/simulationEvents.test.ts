import { Hit } from "@shared/constants/hitTypes";
import * as rng from "@shared/utils/rng";
import { afterEach, describe, expect, it, vi } from "vitest";

import { makeState } from "@test/testHelpers";

import type { GameAction, State } from "./gameStateTypes";
import reducer from "./reducer";
import { observeReduction } from "./simulationEvents";

afterEach(() => vi.restoreAllMocks());

function observe(state: State, action: GameAction, rolls: number[]) {
  const random = vi.spyOn(rng, "random").mockReturnValue(0.5);
  for (const roll of rolls) random.mockReturnValueOnce(roll);
  // Deliberately do not accumulate narration; the same event must be emitted
  // even when the consumer has no play-by-play strings available at all.
  const result = observeReduction(
    reducer(() => {}),
    { state, sequence: 0, latestEvent: null },
    action,
  );
  expect(result.latestEvent?.before).toBe(state);
  expect(result.latestEvent?.after).toBe(result.state);
  expect(result.latestEvent?.sequence).toBe(1);
  return result;
}

describe("authoritative source event capture", () => {
  it.each([
    ["line_drive", 0.4, "single", Hit.Single],
    ["line_drive", 0.7, "double", Hit.Double],
    ["line_drive", 0.9, "triple", Hit.Triple],
    ["deep_fly", 0.95, "home-run", Hit.Homerun],
  ] as const)("reports committed hit %s %s as %s", (battedBallType, roll, kind, hitType) => {
    const result = observe(
      makeState(),
      { type: "hit", payload: { battedBallType }, presentation: { pitchType: "curveball" } },
      [roll],
    );
    expect(result.latestEvent?.outcome).toMatchObject({ kind, pitchType: "curveball" });
    expect(result.state.playLog.at(-1)?.event).toBe(hitType);
  });

  it.each([
    ["groundout", [0.1], [0, 0, 0], 1, 1],
    ["double-play", [0.1, 0.1], [1, 0, 0], 2, 2],
    ["fielder-choice", [0.1, 0.9], [1, 0, 0], 1, 2],
  ] as const)(
    "reports resolved force play %s rather than guessing from a generic hit action",
    (kind, rolls, baseLayout, outs, forceBase) => {
      const state = makeState({ baseLayout: [...baseLayout], outs: 0 });
      const result = observe(state, { type: "hit", payload: { battedBallType: "weak_grounder" } }, [
        ...rolls,
      ]);
      expect(result.latestEvent?.outcome).toMatchObject({ kind, contact: "ground", forceBase });
      expect(result.state.outs).toBe(outs);
      expect(result.state.playLog).toEqual(state.playLog);
      if (kind === "fielder-choice") expect(result.state.baseLayout[0]).toBe(1);
    },
  );

  it("reports caught fly balls, not hits, from the committed contact branch", () => {
    const result = observe(
      makeState({ outs: 0 }),
      { type: "hit", payload: { battedBallType: "medium_fly" } },
      [0.1],
    );
    expect(result.latestEvent?.outcome).toMatchObject({ kind: "flyout", contact: "fly" });
    expect(result.state.outs).toBe(1);
  });

  it.each([
    [0, 0.99, "ball"],
    [0, 0, "called-strike"],
    [3, 0.99, "walk"],
  ] as const)("reports actual wait outcome at %s balls with roll %s as %s", (balls, roll, kind) => {
    const state = makeState({ balls });
    const result = observe(state, { type: "wait", payload: { pitchType: "fastball" } }, [roll]);
    expect(result.latestEvent?.outcome).toMatchObject({ kind, pitchType: "fastball" });
    if (kind === "walk") {
      expect(result.latestEvent?.outcome).toMatchObject({ intentional: false });
      expect(result.state.playLog.at(-1)?.event).toBe(Hit.Walk);
    }
  });

  it.each([
    [0, "steal", [0, 1, 0], 0],
    [0.99, "caught-stealing", [0, 0, 0], 1],
  ] as const)("reports actually resolved steal %s as %s", (roll, kind, bases, outs) => {
    const state = makeState({
      baseLayout: [1, 0, 0],
      baseRunnerIds: ["runner", null, null],
      outs: 0,
    });
    const result = observe(state, { type: "steal_attempt", payload: { base: 0, successPct: 70 } }, [
      roll,
    ]);
    expect(result.latestEvent?.outcome).toEqual({ kind, targetBase: 2 });
    expect(result.state.baseLayout).toEqual(bases);
    expect(result.state.outs).toBe(outs);
  });

  it("reports the actual sacrifice bunt including its force target, without classifying the log", () => {
    const state = makeState({ baseLayout: [1, 0, 0], outs: 0 });
    const result = observe(state, { type: "bunt_attempt" }, [0.4]);
    expect(result.latestEvent?.outcome).toEqual({
      kind: "groundout",
      contact: "ground",
      bunt: true,
      sacrificeBunt: true,
      forceBase: 1,
    });
    expect(result.state.baseLayout).toEqual([0, 1, 0]);
    expect(result.state.outs).toBe(1);
  });
});
