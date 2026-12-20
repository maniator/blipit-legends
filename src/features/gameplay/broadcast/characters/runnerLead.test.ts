import { type SkinnedMesh, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { ATTEMPT } from "../model/actionClock";
import { BAG_SIZE, BAG_TOP, BASES, INFIELD_HEIGHT } from "../model/field";
import { sampleBroadcastIdle, sampleBroadcastPlay } from "../model/movement";
import { event, game } from "../model/transitionFixtures.testHelpers";
import {
  createFieldTransition,
  fieldTransitionDuration,
  sampleFieldTransition,
} from "../model/transitions";
import { loadCharacterFactory } from "./index";
import { loadExport, mockPlayerTextures } from "./rigFixture.testHelpers";

beforeEach(mockPlayerTextures);
afterEach(() => vi.restoreAllMocks());

function clearance(shoe: SkinnedMesh, bag: Vector3) {
  const point = new Vector3();
  const lowest = [Infinity, Infinity];
  const indices = shoe.geometry.attributes.skinIndex;
  for (let i = 0; i < indices.count; i++) {
    shoe.getVertexPosition(i, point).applyMatrix4(shoe.matrixWorld).sub(bag);
    const overBag = (Math.abs(point.x) + Math.abs(point.z)) * Math.SQRT1_2 <= BAG_SIZE / 2;
    const side = shoe.skeleton.bones[indices.getX(i)].name.startsWith("left") ? 0 : 1;
    lowest[side] = Math.min(lowest[side], point.y - (overBag ? BAG_TOP : INFIELD_HEIGHT));
  }
  return lowest;
}

it.each(["L", "R"] as const)(
  "plants and gathers both cleats before breaking for second and third (%s)",
  async (handedness) => {
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
    const factory = await loadCharacterFactory();
    try {
      for (const targetBase of [2, 3] as const) {
        const id = targetBase === 2 ? "Hunt" : "F230";
        const before: typeof game = {
          ...game,
          baseLayout: targetBase === 2 ? [1, 0, 0] : [0, 1, 0],
          baseRunnerIds: targetBase === 2 ? [id, null, null] : [null, id, null],
        };
        const play = event(before, before, {
          kind: targetBase === 2 ? "steal" : "caught-stealing",
          targetBase,
        });
        const runner = play.before.players.find((a) => a.role === "runner")!;
        runner.handedness = handedness;
        const actor = factory.createCharacter(runner);
        const { group } = actor;
        const bag = new Vector3(...BASES[targetBase - 1]);
        const shoe = group.getObjectByName("Footwear") as SkinnedMesh;
        const sample = (phase: number) => {
          const pose = sampleBroadcastPlay(play, phase).players.find((a) => a.id === runner.id)!;
          group.position.fromArray(pose.position);
          group.rotation.y = pose.heading;
          actor.setAnimation(pose.motion, pose.motionProgress, pose.hands, pose.strideWeight);
          group.updateMatrixWorld(true);
          return [
            "leftFoot",
            "rightFoot",
            "leftShin",
            "rightShin",
            "hips",
            "leftHand",
            "rightHand",
          ].map((name) => group.getObjectByName(name)!.getWorldPosition(new Vector3()));
        };
        const planted: (Vector3 | undefined)[] = [];
        const lifts = [0, 0];
        for (let step = 0; step <= 72; step++) {
          const joints = sample((ATTEMPT.break * step) / 72);
          const gaps = clearance(shoe, bag);
          expect(joints[0].distanceTo(joints[1])).toBeLessThan(1);
          for (const [i, gap] of gaps.entries()) {
            expect(gap).toBeGreaterThan(-0.003);
            if (step === 0 || step === 72) expect(gap).toBeLessThan(0.004);
            if (gap > 0.006) {
              if (planted[i]) lifts[i]++;
              planted[i] = undefined;
            } else {
              planted[i] ??= joints[i];
              expect(joints[i].distanceTo(planted[i])).toBeLessThan(0.01);
            }
          }
        }
        expect(lifts).toEqual([3, 3]);
        const at = sample(ATTEMPT.break);
        const moving = sample(ATTEMPT.break + 1e-7);
        moving.forEach((point, i) => expect(point.distanceTo(at[i])).toBeLessThan(0.001));
        // A replay seek must reconstruct the same supports without a previous step.
        sample(0.49);
        sample(ATTEMPT.break).forEach((point, i) =>
          expect(point.distanceTo(at[i])).toBeLessThan(1e-6),
        );
        actor.dispose();
      }
    } finally {
      factory.dispose();
    }
  },
);

it("keeps an inside cleat on the bag through a hold, the turn and the next lead", async () => {
  vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
  const factory = await loadCharacterFactory();
  try {
    const play = event(
      { ...game, baseLayout: [1, 0, 1], baseRunnerIds: ["p_fix_away_7", null, "Cho"] },
      {
        ...game,
        batterIndex: [1, 0],
        baseLayout: [1, 1, 1],
        baseRunnerIds: ["a0", "p_fix_away_7", "Cho"],
      },
      { kind: "single", contact: "line" },
    );
    const change = createFieldTransition(play.after, play)!;
    const duration = fieldTransitionDuration(6500, change);
    const next = event(
      {
        ...game,
        batterIndex: [1, 0],
        baseLayout: [1, 1, 1],
        baseRunnerIds: ["a0", "p_fix_away_7", "Cho"],
      },
      game,
    );
    const idle = sampleBroadcastIdle(play.after);
    for (const runner of play.after.players.filter((p) => p.role === "runner")) {
      const bag = new Vector3(...BASES[runner.base!]);
      const actor = factory.createCharacter(runner);
      const { group } = actor;
      const shoe = group.getObjectByName("Footwear") as SkinnedMesh;
      let plant: Vector3 | undefined;
      let last: Vector3 | undefined;
      for (const frame of [
        sampleBroadcastPlay(play, 0.999999),
        // The long cleat on the runner from yes-272-1 #199 comes
        // closest to the rim between the 140 and 160 ms samples.
        ...Array.from({ length: 81 }, (_, i) => i * 20)
          .concat((1000 * 17) / 120)
          .sort((a, b) => a - b)
          .map((ms) => sampleFieldTransition(change, ms / duration)),
        idle,
        sampleBroadcastPlay(next, 0),
      ]) {
        const step = frame.players.find((a) => a.id === runner.id)!;
        group.position.fromArray(step.position);
        group.rotation.y = step.heading;
        actor.setAnimation(step.motion, step.motionProgress, step.hands, step.strideWeight);
        group.updateMatrixWorld(true);
        const [left, right] = clearance(shoe, bag);
        expect(Math.abs(left)).toBeLessThan(0.003);
        expect(right).toBeGreaterThan(-0.003);
        const ankle = group.getObjectByName("leftFoot")!.getWorldPosition(new Vector3());
        plant ??= ankle;
        expect(ankle.distanceTo(plant)).toBeLessThan(0.001);
        const trail = group.getObjectByName("rightFoot")!.getWorldPosition(new Vector3());
        if (last) expect(trail.distanceTo(last)).toBeLessThan(runner.base === 3 ? 0.001 : 0.09);
        last = trail;
      }
      actor.dispose();
    }
  } finally {
    factory.dispose();
  }
});

it("hands the knee bend back to the traveling gait without a one-frame snap", async () => {
  vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
  const factory = await loadCharacterFactory();
  try {
    const id = "p_fix_away_4";
    const play = event(
      { ...game, baseLayout: [1, 0, 0], baseRunnerIds: [id, null, null] },
      { ...game, baseLayout: [1, 1, 0], baseRunnerIds: ["a0", id, null] },
      { kind: "walk", intentional: false },
    );
    const runner = play.before.players.find((p) => p.id === id)!;
    const pose = (p: number) => sampleBroadcastPlay(play, p).players.find((a) => a.id === id)!;
    let before = 0.36,
      after = 0.98;
    for (let i = 0; i < 26; i++) {
      const mid = (before + after) / 2;
      if ((pose(mid).hands?.leadStep?.drive ?? Infinity) < 1.56) before = mid;
      else after = mid;
    }
    for (const side of ["R", "L"] as const) {
      runner.handedness = side;
      const actor = factory.createCharacter(runner);
      const { group } = actor;
      const sample = (p: number) => {
        const step = pose(p);
        group.position.fromArray(step.position);
        group.rotation.y = step.heading;
        actor.setAnimation(step.motion, step.motionProgress, step.hands, step.strideWeight);
        group.updateMatrixWorld(true);
        return ["Uniform", "Footwear"].flatMap((name) => {
          const mesh = group.getObjectByName(name) as SkinnedMesh;
          return Array.from({ length: mesh.geometry.attributes.position.count }, (_, i) =>
            mesh.getVertexPosition(i, new Vector3()).applyMatrix4(mesh.matrixWorld),
          );
        });
      };
      const start = sample(before);
      const end = sample(after);
      const jump = end.reduce((max, point, i) => Math.max(max, point.distanceTo(start[i])), 0);
      expect(jump).toBeLessThan(0.0001);
      actor.dispose();
    }
  } finally {
    factory.dispose();
  }
});
