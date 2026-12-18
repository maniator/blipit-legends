import type { State } from "@feat/gameplay/context/gameStateTypes";
import { createFreshGameState } from "@feat/gameplay/context/initialState";
import reducer from "@feat/gameplay/context/reducer";
import { observeReduction, type SimulationOutcome } from "@feat/gameplay/context/simulationEvents";
import { getRngState, restoreRng } from "@shared/utils/rng";
import { describe, expect, it } from "vitest";

import { BASES, distanceXZ } from "./field";
import { createBroadcastSnapshot, deriveBroadcastPlay, sampleBroadcastPlay } from "./index";
import { selectedFielder } from "./trajectory";
import type { BroadcastFrame } from "./types";

const game = {
  ...createFreshGameState(["away", "home"]),
  gameInstanceId: "movement-test",
};

function project(before: State, after: State, outcome: SimulationOutcome) {
  const snapshot = createBroadcastSnapshot(before);
  const next = createBroadcastSnapshot(after, [], { before, after, outcome, sequence: 1 });
  return deriveBroadcastPlay(snapshot, next)!;
}

const receiver = (frame: BroadcastFrame, base: number) =>
  frame.players.find(
    (p) =>
      ["fielder", "pitcher"].includes(p.role) &&
      ["catch", "tag"].includes(p.motion) &&
      distanceXZ(p.position, BASES[base]) <= 1,
  );

describe("defensive coverage and throw relay", () => {
  it.each([
    { kind: "groundout", contact: "ground", forceBase: 1 },
    { kind: "fielder-choice", contact: "ground", forceBase: 2 },
    { kind: "fielder-choice", contact: "ground", forceBase: 3, bunt: true },
    { kind: "double-play", contact: "ground", forceBase: 2 },
  ] satisfies SimulationOutcome[])("covers every throw for $kind at $forceBase", (outcome) => {
    // Vary the visual spray over deterministic pitch keys. This exercises plays
    // where the traditional bag defender is also the initial ball collector.
    let collectorConflicts = 0;
    for (let pitchKey = 1; pitchKey <= 128; pitchKey++) {
      const before: State = {
        ...game,
        pitchKey: pitchKey - 1,
        baseLayout: [1, 1, 0],
        baseRunnerIds: ["first-runner", "second-runner", null],
      };
      const play = project(before, { ...before, pitchKey }, outcome);
      const collector = selectedFielder(play)!;
      const target = outcome.forceBase!;
      if (collector.slot === (target === 1 ? "1B" : target === 2 ? "2B" : "3B"))
        collectorConflicts++;
      const frame = sampleBroadcastPlay(play, 0.82);
      const receiving = receiver(frame, target);
      expect(receiving, `catcher at base ${target} on pitch ${pitchKey}`).toBeDefined();
      expect(receiving?.id).not.toBe(collector.id);
      expect(distanceXZ(frame.ball, BASES[target])).toBeLessThan(0.1);
      if (outcome.kind === "double-play") {
        const finalThrow = sampleBroadcastPlay(play, 0.97);
        const first = receiver(finalThrow, 1);
        expect(first).toBeDefined();
        expect(first?.id).not.toBe(receiving?.id);
        expect(first?.id).not.toBe(collector.id);
        expect(distanceXZ(finalThrow.ball, BASES[1])).toBeLessThan(0.1);
        expect(finalThrow.players.find((p) => p.id === receiving?.id)?.motion).toBe("throw");
      }
    }
    // At least one force-base conflict on each target must have been covered.
    // The default deep-infield spray never puts the corner 3B nearest on some parks.
    if (outcome.forceBase === 2) expect(collectorConflicts).toBeGreaterThan(0);
  });

  it.each([2, 3] as const)("covers a catcher's throw to base %i", (targetBase) => {
    const play = project(game, { ...game, pitchKey: 1 }, { kind: "caught-stealing", targetBase });
    const frame = sampleBroadcastPlay(play, 0.85);
    expect(receiver(frame, targetBase)).toBeDefined();
    expect(distanceXZ(frame.ball, BASES[targetBase])).toBeLessThan(0.1);
  });
});

describe("event-local anonymous occupancy", () => {
  it("moves the actual null-ID bunt fielder's-choice runner to third on the next hit", () => {
    const before: State = {
      ...game,
      baseLayout: [1, 0, 0],
      baseRunnerIds: ["known-lead", null, null],
    };
    const reduce = reducer(() => {});
    restoreRng(8);
    const bunt = observeReduction(
      reduce,
      { state: before, latestEvent: null, sequence: 0 },
      {
        type: "bunt_attempt",
      },
    );
    expect(bunt.latestEvent?.outcome.kind).toBe("fielder-choice");
    expect(bunt.state.baseLayout).toEqual([1, 0, 0]);
    expect(bunt.state.baseRunnerIds).toEqual([null, null, null]);
    restoreRng(1);
    const hit = observeReduction(reduce, bunt, {
      type: "hit",
      payload: { battedBallType: "hard_grounder", strategy: "balanced" },
    });
    expect(hit.latestEvent?.outcome.kind).toBe("single");
    expect(hit.state.baseLayout).toEqual([1, 0, 1]);
    expect(hit.state.baseRunnerIds[2]).toBeNull();
    const rng = getRngState();
    const prior = createBroadcastSnapshot(bunt.state, [], bunt.latestEvent);
    const current = createBroadcastSnapshot(hit.state, [], hit.latestEvent);
    const play = deriveBroadcastPlay(prior, current)!;
    const oldRunner = play.before.players.find((p) => p.role === "runner")!;
    expect(oldRunner.anonymousRunner).toBe(true);
    const enRoute = sampleBroadcastPlay(play, 0.72).players.find((p) => p.id === oldRunner.id)!;
    expect(enRoute.motion).toBe("run");
    expect(distanceXZ(enRoute.position, BASES[1])).toBeGreaterThan(10);
    const atThird = sampleBroadcastPlay(play, 0.98).players.find((p) => p.id === oldRunner.id)!;
    expect(distanceXZ(atThird.position, BASES[3])).toBeLessThan(0.1);
    const settled = sampleBroadcastPlay(play, 1).players.find(
      (p) => p.role === "runner" && p.base === 3,
    )!;
    expect(settled.position).toEqual(atThird.position);
    expect(settled.name).toBe(oldRunner.name);
    expect(settled.number).toBe(oldRunner.number);
    expect(settled.handedness).toBe(oldRunner.handedness);
    expect(getRngState()).toBe(rng);
  });

  it("uses the score delta for the leading anonymous runner and leaves the trailing runner on third", () => {
    const before: State = {
      ...game,
      baseLayout: [1, 1, 0],
      baseRunnerIds: [null, null, null],
    };
    const hitter = createBroadcastSnapshot(before).players.find((p) => p.role === "batter")!.id;
    const after: State = {
      ...before,
      pitchKey: 1,
      batterIndex: [1, 0],
      baseLayout: [1, 0, 1],
      baseRunnerIds: [hitter, null, null],
      score: [1, 0],
    };
    const play = project(before, after, { kind: "single", contact: "line" });
    const frame = sampleBroadcastPlay(play, 0.98);
    expect(frame.players.find((p) => p.role === "runner" && p.base === 1)?.position).toEqual(
      BASES[3],
    );
    expect(frame.players.find((p) => p.role === "runner" && p.base === 2)?.position).toEqual(
      BASES[4],
    );
    expect(frame.players.find((p) => p.role === "batter")?.position).toEqual(BASES[1]);
  });

  it("reserves the new batter’s anonymous first base on a legacy bunt fielder's choice", () => {
    const before: State = {
      ...game,
      baseLayout: [1, 1, 0],
      baseRunnerIds: [null, null, null],
    };
    const after: State = {
      ...before,
      pitchKey: 1,
      batterIndex: [1, 0],
      baseLayout: [1, 0, 1],
    };
    const play = project(before, after, {
      kind: "fielder-choice",
      contact: "ground",
      forceBase: 2,
      bunt: true,
    });
    const frame = sampleBroadcastPlay(play, 0.98);
    expect(frame.players.find((p) => p.role === "runner" && p.base === 1)?.position).toEqual(
      BASES[2],
    );
    expect(frame.players.find((p) => p.role === "runner" && p.base === 2)?.position).toEqual(
      BASES[3],
    );
    expect(frame.players.find((p) => p.role === "batter")?.position).toEqual(BASES[1]);
  });
});
