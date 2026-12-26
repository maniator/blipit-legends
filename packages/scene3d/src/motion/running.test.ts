import { describe, expect, it } from "vitest";

import { sampleMotion } from ".";
import { recordedRun } from "./recorded/running";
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
 * Gumlark, 2026-12-22: "still doesn't look like running 100%". The same joints in the recordings:
 * a lean of 0 to 5 degrees at 3.5 to 5 m/s (11 in one that is still speeding up), shoulders turning
 * 20 to 37 degrees in all, hips 8 to 17, and a head that sways 3 to 8 cm.
 */
describe.each([3.5, 4.5, 5.3, 6.2, 7, 8.2])("a steady run at %d m/s", (speed) => {
  it.each([0, 0.5, 1])("holds itself as recorded runners do, style %d", (style) => {
    const { lean, shoulders, hips, head } = measure(speed, style);
    expect(mean(lean)).toBeGreaterThan(2);
    // Shoulders come forward a little as the elbows stay in.
    expect(mean(lean)).toBeLessThan(14.5);
    expect(reach(shoulders)).toBeGreaterThan(14);
    expect(reach(shoulders)).toBeLessThan(42);
    expect(reach(hips)).toBeLessThan(18);
    expect(reach(head)).toBeLessThan(0.09);
  });
});

/** Reported by a reviewer: the recording ended a little off where it began, so the trunk jolted once a stride. */
it.each([
  ["one jogger", 0, 0],
  ["the other jogger", 0, 1],
  ["the runner", 1, 0.5],
])("the recorded stride of %s goes round without a jolt", (_, urgency, style) => {
  const STEPS = 60;
  const trunk = Array.from({ length: STEPS + 2 }, (__, i) => {
    const { chest, hips } = recordedRun({ phase: i / STEPS, urgency, style, size: 1, arms: 0 });
    return [chest[0], chest[1], hips[0], hips[1]];
  });
  for (let i = 1; i <= STEPS; i += 1)
    trunk[i].forEach((now, axis) => {
      const change = trunk[i + 1][axis] - 2 * now + trunk[i - 1][axis];
      expect(Math.abs(change), `axis ${axis} at ${i} of ${STEPS}`).toBeLessThan(1);
    });
});

/** Gumlark, 2026-12-23: "I'm not sure why the elbows are going all the way up to the top of the shoulders." */
describe.each([3, 4.5, 5.3, 6.2, 7, 8.2, 9])("the arms of a run at %d m/s", (speed) => {
  it.each([0, 0.5, 1])("swing from the shoulder with the elbow low, style %d", (style) => {
    const seen = { below: [], behind: [], hand: [] } as Record<string, number[]>;
    for (let t = 1; t < 3; t += 1 / 60) {
      const params = { side: "R" as const, speed, travelled: speed * t, style };
      const pose = sampleMotion(speed < 5 ? "jog" : "run", t, params);
      const joints = jointPositions(solvePose(pose, REST_SKELETON), REST_SKELETON);
      for (const side of ["l", "r"] as const) {
        const [shoulder, elbow] = [joints[`upperarm_${side}`], joints[`lowerarm_${side}`]];
        seen.below.push(shoulder[1] - elbow[1]);
        seen.behind.push(Math.atan2(shoulder[2] - elbow[2], shoulder[1] - elbow[1]) / DEG);
        seen.hand.push(joints[`hand_${side}`][1] - shoulder[1]);
      }
    }
    expect(Math.min(...seen.below)).toBeGreaterThan(0.13);
    // Back they do go: past the ribs, never out behind like a wing.
    expect(Math.max(...seen.behind)).toBeGreaterThan(35);
    expect(Math.max(...seen.behind)).toBeLessThan(60);
    // Flat out, the wrist comes up to the shoulder in front, and the fingers to the chin.
    if (speed >= 7) expect(Math.max(...seen.hand)).toBeGreaterThan(-0.1);
  });
});
