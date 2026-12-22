import { getMotionInfo, sampleMotion } from "@feat/broadcast/motion";
import { REST_SKELETON } from "@feat/broadcast/motion/skeleton";
import { jointPositions, solvePose } from "@feat/broadcast/motion/solver";
import { ALL_MOTIONS, angleBetween, armOutside } from "@feat/broadcast/motion/testProbe";
import type { BodyPose } from "@feat/broadcast/motion/types";
import { describe, expect, it } from "vitest";

import { blendPoses } from "./poseBlend";

const SIDES = ["l", "r"] as const;
/** Presses on the chest at most, unless the movement itself has the arm closer. */
const INSIDE = 0.7;
const STEPS = 20;

const poses = (at: "start" | "end") =>
  ALL_MOTIONS.map((name) => {
    const t = at === "start" ? 0 : getMotionInfo(name).duration;
    return { name, pose: sampleMotion(name, t, { side: "R", style: 0.5 }) };
  });

const armsOf = (pose: BodyPose) => {
  const { rotations } = solvePose(pose, REST_SKELETON);
  return SIDES.map((side) => rotations[`upperarm_${side}`]);
};

describe("going from any movement to any other", () => {
  const [ends, starts] = [poses("end"), poses("start")];

  it.each(ends.map(({ name }) => name))("from %s, arms go round the body", (name) => {
    const from = ends.find((end) => end.name === name)!.pose;
    const wrong: string[] = [];
    for (const { name: next, pose: to } of starts) {
      const least = SIDES.map((side) =>
        Math.min(INSIDE, armOutside(from, side), armOutside(to, side)),
      );
      let last = armsOf(from);
      for (let n = 1; n <= STEPS; n += 1) {
        const pose = blendPoses(from, to, n / STEPS);
        const arms = armsOf(pose);
        SIDES.forEach((side, i) => {
          const near = armOutside(pose, side);
          if (near < least[i] - 0.02)
            wrong.push(`${next} ${side} ${near.toFixed(2)} at ${n / STEPS}`);
          const jump = (angleBetween(last[i], arms[i]) * 180) / Math.PI;
          if (jump > 45) wrong.push(`${next} ${side} jumps ${jump.toFixed(0)}° at ${n / STEPS}`);
        });
        last = arms;
      }
    }
    expect(wrong).toEqual([]);
  });

  it("begins and ends exactly where the movements are", () => {
    const [from, to] = [ends[0].pose, starts[starts.length - 1].pose];
    for (const [k, pose] of [
      [1e-6, from],
      [1 - 1e-6, to],
    ] as const) {
      const joints = jointPositions(
        solvePose(blendPoses(from, to, k), REST_SKELETON),
        REST_SKELETON,
      );
      const wanted = jointPositions(solvePose(pose, REST_SKELETON), REST_SKELETON);
      for (const bone of ["hand_l", "hand_r", "lowerarm_l", "lowerarm_r"] as const)
        for (const axis of [0, 1, 2]) expect(joints[bone][axis]).toBeCloseTo(wanted[bone][axis], 3);
    }
  });
});
