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
  it("clears the pivot lane on a double play with an existing runner at second", () => {
    const before: State = {
      ...game,
      baseLayout: [1, 1, 0],
      baseRunnerIds: ["forced", "survivor", null],
    };
    restoreRng(7);
    const { state, latestEvent } = observeReduction(
      reducer(() => {}),
      { state: before, latestEvent: null, sequence: 0 },
      { type: "hit", payload: { battedBallType: "hard_grounder", strategy: "balanced" } },
    );
    expect(latestEvent?.outcome.kind).toBe("double-play");
    expect(state.baseRunnerIds).toEqual([null, "survivor", null]);
    const play = project(before, state, latestEvent!.outcome);
    const pivot = receiver(sampleBroadcastPlay(play, 0.82), 2)!;
    for (let i = 82; i < 100; i++) {
      const { players } = sampleBroadcastPlay(play, i / 100);
      const retired = players.find((p) => p.id === "forced")!;
      const held = players.find((p) => p.id === "survivor")!;
      const defender = players.find((p) => p.id === pivot.id)!;
      expect(distanceXZ(retired.position, held.position)).toBeGreaterThan(0.8);
      expect(distanceXZ(retired.position, defender.position)).toBeGreaterThan(0.8);
      expect(distanceXZ(held.position, defender.position)).toBeGreaterThan(0.8);
      if (i === 99) expect(distanceXZ(held.position, BASES[2])).toBeLessThan(0.25);
    }
    const settled = sampleBroadcastPlay(play, 1).players.filter((p) => p.role === "runner");
    expect(settled).toMatchObject([{ id: "survivor", position: BASES[2] }]);
  });

  it("begins pitching fielders at their delivery follow-through, including first-base cover", () => {
    const roles = new Set<string>();
    for (let pitchKey = 1; pitchKey <= 128; pitchKey++) {
      const play = project(
        game,
        { ...game, pitchKey },
        {
          kind: "groundout",
          contact: "ground",
          forceBase: 1,
        },
      );
      const collector = selectedFielder(play);
      if (collector?.slot !== "P" && collector?.slot !== "1B") continue;
      roles.add(collector.slot);
      const pitcher = (p: number) =>
        sampleBroadcastPlay(play, p).players.find((player) => player.role === "pitcher")!;
      expect(distanceXZ(pitcher(0.35999).position, pitcher(0.36001).position)).toBeLessThan(0.01);
    }
    expect(roles).toEqual(new Set(["P", "1B"]));
  });

  it("gathers the ball and recovers after a diving catch instead of freezing on the turf", () => {
    const play = project(game, { ...game, pitchKey: 1 }, { kind: "flyout", contact: "line" });
    const catchFrame = sampleBroadcastPlay(play, 0.67);
    const catcher = catchFrame.players.find((p) => p.hands?.holding)!;
    expect(catcher.motion).toBe("dive");
    let phase = catcher.motionProgress;
    let ball = catchFrame.ball;
    for (let i = 68; i <= 96; i++) {
      const frame = sampleBroadcastPlay(play, i / 100);
      const fielder = frame.players.find((p) => p.id === catcher.id)!;
      expect(fielder.hands?.holding).toBe("glove");
      expect(fielder.hands?.glove).toEqual(frame.ball);
      expect(fielder.motionProgress).toBeGreaterThanOrEqual(phase);
      expect(distanceXZ(frame.ball, ball)).toBeLessThan(0.1);
      expect(Math.abs(frame.ball[1] - ball[1])).toBeLessThan(0.12);
      phase = fielder.motionProgress;
      ball = frame.ball;
    }
    expect(phase).toBeGreaterThan(0.95);
    expect(ball[1]).toBeGreaterThan(1);
  });

  it("runs out a sacrifice fly, then clears the base path while the lead runner scores", () => {
    const play = project(
      { ...game, baseLayout: [0, 1, 1], baseRunnerIds: [null, "held", "scorer"] },
      {
        ...game,
        pitchKey: 1,
        score: [1, 0],
        baseLayout: [0, 1, 0],
        baseRunnerIds: [null, "held", null],
      },
      { kind: "flyout", contact: "line" },
    );
    const batter = (frame: BroadcastFrame) => frame.players.find((p) => p.role === "batter")!;
    const scorer = (p: number) =>
      sampleBroadcastPlay(play, p).players.find((actor) => actor.id === "scorer")!;
    const distance = (p: number) => distanceXZ(scorer(p).position, BASES[3]);
    expect(distance(0.67)).toBeCloseTo(0);
    expect(distance(0.676)).toBeGreaterThan(0);
    expect(distance(0.676)).toBeLessThan(0.06);
    expect(scorer(0.676).strideWeight).toBeLessThan(0.4);
    expect(distance(0.71) - distance(0.69)).toBeGreaterThan(distance(0.69));
    expect(distance(0.98) - distance(0.97)).toBeCloseTo(distance(0.99) - distance(0.98));
    expect(batter(sampleBroadcastPlay(play, 0.36)).motion).toBe("swing");
    let previous = batter(sampleBroadcastPlay(play, 0.48)).position;
    for (let i = 49; i < 100; i++) {
      const frame = sampleBroadcastPlay(play, i / 100);
      const hitter = batter(frame);
      expect(distanceXZ(hitter.position, previous)).toBeLessThan(0.6);
      if (i <= 67) {
        expect(hitter.motion).toBe("run");
        expect(distanceXZ(hitter.position, BASES[1])).toBeLessThan(distanceXZ(previous, BASES[1]));
      }
      for (const other of frame.players) {
        if (other !== hitter)
          expect(distanceXZ(other.position, hitter.position)).toBeGreaterThan(0.8);
      }
      previous = hitter.position;
    }
    const scoring = sampleBroadcastPlay(play, 0.98);
    expect(scoring.players.find((p) => p.id === "scorer")?.position).toEqual(BASES[4]);
    const hitter = batter(scoring);
    expect(hitter.motion).toBe("walk");
    expect(hitter.position[0] + hitter.position[2]).toBeLessThan(-2);
    expect(distanceXZ(hitter.position, BASES[1])).toBeGreaterThan(8);
  });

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
      expect(frame.ball).toEqual(receiving!.hands?.glove);
      expect(receiving!.defense?.bag).toEqual(BASES[target]);
      if (target === 1) {
        expect(distanceXZ(frame.ball, BASES[target])).toBeGreaterThan(1.1);
        expect(distanceXZ(frame.ball, BASES[target])).toBeLessThan(1.25);
        expect(distanceXZ(receiving!.position, BASES[target])).toBeLessThan(0.33);
      } else {
        // At a pivot the cleat, not the glove, belongs on the bag.
        // Meet the feed out in front of the chest on the infield side.
        expect(distanceXZ(receiving!.position, BASES[target])).toBeLessThan(0.22);
        expect(distanceXZ(frame.ball, BASES[target])).toBeCloseTo(0.325, 3);
        expect(distanceXZ(frame.ball, receiving!.position)).toBeGreaterThan(0.46);
        expect(distanceXZ(frame.ball, collector.position)).toBeLessThan(
          distanceXZ(BASES[target], collector.position),
        );
      }
      if (outcome.kind === "double-play") {
        const finalThrow = sampleBroadcastPlay(play, 0.97);
        const first = receiver(finalThrow, 1);
        expect(first).toBeDefined();
        expect(first?.id).not.toBe(receiving?.id);
        expect(first?.id).not.toBe(collector.id);
        expect(finalThrow.ball).toEqual(first!.hands?.glove);
        expect(first!.defense?.bag).toEqual(BASES[1]);
        expect(distanceXZ(first!.position, BASES[1])).toBeLessThan(0.33);
        expect(distanceXZ(finalThrow.ball, BASES[1])).toBeGreaterThan(0.6);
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
