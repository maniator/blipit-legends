import { describe, expect, it } from "vitest";

import { sampleMotion } from "./index";
import { REST_SKELETON } from "./skeleton";
import { type JointPositions, jointPositions, solvePose } from "./solver";

const DEG = Math.PI / 180;
const middle = (joints: JointPositions, bone: "thigh" | "upperarm") =>
  [0, 1, 2].map((axis) => (joints[`${bone}_l`][axis] + joints[`${bone}_r`][axis]) / 2);
const across = (joints: JointPositions, bone: "thigh" | "upperarm"): number => {
  const [left, right] = [joints[`${bone}_l`], joints[`${bone}_r`]];
  return Math.atan2(left[2] - right[2], left[0] - right[0]) / DEG;
};
const reach = (values: readonly number[]): number => Math.max(...values) - Math.min(...values);
const mean = (values: readonly number[]): number =>
  values.reduce((sum, value) => sum + value, 0) / values.length;

/** Two seconds of a steady run, measured on the joints as they are drawn. */
const measure = (speed: number, style: number) => {
  const seen = { lean: [], shoulders: [], hips: [], head: [] } as Record<string, number[]>;
  for (let t = 1; t < 3; t += 1 / 60) {
    const pose = sampleMotion(speed < 5 ? "jog" : "run", t, {
      side: "R",
      speed,
      travelled: speed * t,
      style,
    });
    const joints = jointPositions(solvePose(pose, REST_SKELETON), REST_SKELETON);
    const [hips, shoulders] = [middle(joints, "thigh"), middle(joints, "upperarm")];
    seen.lean.push(Math.atan2(shoulders[2] - hips[2], shoulders[1] - hips[1]) / DEG);
    seen.shoulders.push(across(joints, "upperarm"));
    seen.hips.push(across(joints, "thigh"));
    seen.head.push(joints.head[0]);
  }
  return seen;
};

/**
 * Naftali, 2026-12-22: "still doesn't look like running 100%". The same joints in the recordings:
 * a lean of 0 to 5 degrees at 3.5 to 5 m/s (11 in one that is still speeding up), shoulders turning
 * 20 to 37 degrees in all, hips 8 to 17, and a head that sways 3 to 8 cm.
 */
describe.each([3.5, 4.5, 5.3, 6.2, 7, 8.2])("a steady run at %d m/s", (speed) => {
  it.each([0, 0.5, 1])("holds itself as recorded runners do, style %d", (style) => {
    const { lean, shoulders, hips, head } = measure(speed, style);
    expect(mean(lean)).toBeGreaterThan(2);
    expect(mean(lean)).toBeLessThan(14);
    expect(reach(shoulders)).toBeGreaterThan(14);
    expect(reach(shoulders)).toBeLessThan(42);
    expect(reach(hips)).toBeLessThan(18);
    expect(reach(head)).toBeLessThan(0.09);
  });
});
